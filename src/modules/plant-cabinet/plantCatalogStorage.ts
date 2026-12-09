import { useEffect, useSyncExternalStore } from 'react';
import { plantProfiles, setImportedPlantProfiles } from './profiles';
import { DATA_QUALITY, isImportedPlantId, PLANT_CATALOG_VERSION, SOURCE_KIND, type PlantCare, type PlantCatalogRecord, type PlantClimate, type PlantLightRequirements, type PlantSource } from './plantCatalogTypes';

const databaseName = 'engineering-hub-plant-catalog';
const storeName = 'user-records';
const collectionKey = 'catalog';
const listeners = new Set<() => void>();
let imported: readonly PlantCatalogRecord[] = [];
let readPromise: Promise<void> | undefined;
let queue: Promise<void> = Promise.resolve();

type Fields = Record<string, unknown>;

const isRecord = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= 1_000;
const hasKey = (value: unknown, values: object): value is string => typeof value === 'string' && Object.hasOwn(values, value);
const optional = (value: unknown, validate: (value: unknown) => boolean) => value === undefined || validate(value);

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 50 && value.every(isText);
}

function isRange(value: unknown, count: number, minimum: number, maximum: number) {
  return Array.isArray(value) && value.length === count
    && value.every((item, index) => typeof item === 'number' && Number.isFinite(item) && item >= minimum && item <= maximum && (index === 0 || item >= value[index - 1]));
}

function parseSource(value: unknown): PlantSource | undefined {
  if (!isRecord(value) || !isText(value.label) || !isText(value.url) || !hasKey(value.kind, SOURCE_KIND) || !optional(value.license, isText)) return;
  try {
    const url = new URL(value.url);
    if (url.protocol !== 'https:' || url.username || url.password) return;
    return { label: value.label, url: url.href, kind: value.kind as PlantSource['kind'], license: value.license as string | undefined };
  } catch { return undefined; }
}

function isLight(value: unknown): value is PlantLightRequirements {
  return isRecord(value) && hasKey(value.quality, DATA_QUALITY) && optional(value.ppfd, (range) => isRange(range, 3, 0, 3000))
    && optional(value.dli, (range) => isRange(range, 2, 0, 260)) && optional(value.hours, (range) => isRange(range, 2, 0, 24))
    && optional(value.sensitivity, isText) && optional(value.origin, isText);
}

function isClimate(value: unknown): value is PlantClimate {
  return isRecord(value) && hasKey(value.quality, DATA_QUALITY) && optional(value.temperatureC, (range) => isRange(range, 3, -40, 70))
    && optional(value.humidityPercent, (range) => isRange(range, 3, 0, 100)) && optional(value.circulation, isText) && optional(value.origin, isText);
}

function isCare(value: unknown): value is PlantCare {
  if (!isRecord(value) || !optional(value.pests, isTextList) || !optional(value.mistakes, isTextList) || !optional(value.quality, (item) => hasKey(item, DATA_QUALITY))) return false;
  return optional(value.moisture, (item) => ['even', 'moderate', 'dry'].includes(String(item)))
    && optional(value.substrateGroup, (item) => ['aroid', 'moisture', 'epiphyte', 'succulent', 'standard'].includes(String(item)))
    && ['drying', 'selfWatering', 'substrate', 'drainage', 'fertilising', 'repotting', 'toxicity'].every((key) => optional(value[key], isText));
}

function cleanRecord(value: unknown): PlantCatalogRecord | undefined {
  if (!isRecord(value) || !isImportedPlantId(value.id) || !isText(value.name)
    || value.version !== PLANT_CATALOG_VERSION || !hasKey(value.quality, DATA_QUALITY) || !Array.isArray(value.sources) || value.sources.length > 20
    || !optional(value.aliases, isTextList) || !optional(value.lightRequirements, isLight) || !optional(value.climate, isClimate) || !optional(value.care, isCare)
    || !optional(value.exportable, (item) => typeof item === 'boolean') || !optional(value.climbingSupport, (item) => typeof item === 'boolean')) return;

  const textKeys = ['shortName', 'scientificName', 'genus', 'speciesName', 'cultivar', 'identification', 'variegation', 'growth', 'growthForm', 'cabinetFit', 'light', 'watering', 'humidity', 'tip'] as const;
  if (!textKeys.every((key) => optional(value[key], isText))) return;
  const researchedAt = value.researchedAt;
  if (researchedAt !== undefined && (typeof researchedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(researchedAt) || !Number.isFinite(Date.parse(researchedAt))
    || new Date(researchedAt).toISOString().slice(0, 10) !== researchedAt)) return;
  const sources = value.sources.map(parseSource);
  if (!sources.every((source): source is PlantSource => !!source)) return;

  const lightRequirements = isLight(value.lightRequirements) ? value.lightRequirements : undefined;
  const climate = isClimate(value.climate) ? value.climate : undefined;
  const care = isCare(value.care) ? value.care : undefined;
  return {
    ...Object.fromEntries(textKeys.flatMap((key) => isText(value[key]) ? [[key, value[key].trim()]] : [])),
    id: value.id, name: value.name.trim(), quality: value.quality as PlantCatalogRecord['quality'], version: PLANT_CATALOG_VERSION, researchedAt,
    sources, aliases: isTextList(value.aliases) ? [...new Set(value.aliases.map((alias) => alias.trim()))] : undefined,
    climbingSupport: typeof value.climbingSupport === 'boolean' ? value.climbingSupport : undefined,
    exportable: value.exportable === true,
    lightRequirements: lightRequirements && { ppfd: lightRequirements.ppfd, dli: lightRequirements.dli, hours: lightRequirements.hours,
      origin: lightRequirements.origin, sensitivity: lightRequirements.sensitivity, quality: lightRequirements.quality },
    climate: climate && { temperatureC: climate.temperatureC, humidityPercent: climate.humidityPercent,
      circulation: climate.circulation, origin: climate.origin, quality: climate.quality },
    care: care && { substrateGroup: care.substrateGroup, moisture: care.moisture, drying: care.drying, selfWatering: care.selfWatering,
      substrate: care.substrate, drainage: care.drainage, fertilising: care.fertilising, repotting: care.repotting,
      pests: care.pests, mistakes: care.mistakes, toxicity: care.toxicity, quality: care.quality },
  };
}

export function parsePlantCatalogRecords(value: unknown): PlantCatalogRecord[] | undefined {
  if (!Array.isArray(value) || value.length > 5_000) return;
  const records: PlantCatalogRecord[] = [];
  const ids = new Set<string>();
  for (const item of value) {
    const record = cleanRecord(item);
    if (!record || ids.has(record.id)) return;
    ids.add(record.id);
    records.push(record);
  }
  return records;
}

function openDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('Die lokale Pflanzendatenbank ist in diesem Browser nicht verfügbar.')); return; }
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Ein anderes Fenster blockiert den Zugriff auf die Pflanzendatenbank.'));
  });
}

function transaction(write?: (stored: unknown) => readonly PlantCatalogRecord[]) {
  return openDb().then((db) => new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(storeName, write ? 'readwrite' : 'readonly');
    const store = tx.objectStore(storeName);
    const request = store.get(collectionKey);
    let result: unknown;
    let writeError: unknown;
    request.onsuccess = () => {
      result = request.result;
      if (!write) return;
      try {
        result = write(result);
        store.put(result, collectionKey);
      } catch (error) { writeError = error; tx.abort(); }
    };
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onabort = () => { db.close(); reject(writeError ?? tx.error ?? new Error('Die Daten konnten nicht gespeichert werden.')); };
  }));
}

function update(records: readonly PlantCatalogRecord[]) {
  imported = records;
  setImportedPlantProfiles(records);
  listeners.forEach((listener) => listener());
}

export function loadImportedPlantRecords() {
  readPromise ??= transaction().then((value) => {
    if (value === undefined) return;
    const records = parsePlantCatalogRecords(value);
    if (!records) throw new Error('Die lokale Pflanzendatenbank ist nicht lesbar.');
    update(records);
  }).catch((error: unknown) => { readPromise = undefined; throw error; });
  return readPromise;
}

export function importedPlantRecords() { return imported; }
export function exportablePlantRecords() { return imported.filter(({ exportable }) => exportable); }

function persist(records: readonly PlantCatalogRecord[], merge: boolean) {
  const valid = parsePlantCatalogRecords(records);
  if (!valid) return Promise.reject(new Error('Ungültige Pflanzendatensätze oder doppelte Kennungen.'));

  const nextWrite = queue.then(async () => {
    const saved = await transaction((stored) => {
      if (!merge) return valid;
      const previous = stored === undefined ? [] : parsePlantCatalogRecords(stored);
      if (!previous) throw new Error('Die lokale Pflanzendatenbank ist nicht lesbar.');
      const ids = new Set(previous.map(({ id }) => id));
      const merged = [...previous, ...valid.filter(({ id }) => !ids.has(id))];
      if (merged.length > 5_000) throw new Error('Die Pflanzendatenbank kann höchstens 5000 zusätzliche Einträge speichern.');
      return merged;
    });
    update(saved as readonly PlantCatalogRecord[]);
    readPromise = Promise.resolve();
  });
  queue = nextWrite.catch(() => undefined);
  return nextWrite;
}

export function replaceImportedPlantRecords(records: readonly PlantCatalogRecord[]) { return persist(records, false); }
export function mergeImportedPlantRecords(records: readonly PlantCatalogRecord[]) { return persist(records, true); }

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function usePlantCatalog() {
  const catalog = useSyncExternalStore(subscribe, plantProfiles, plantProfiles);
  useEffect(() => { void loadImportedPlantRecords().catch(() => undefined); }, []);
  return catalog;
}
