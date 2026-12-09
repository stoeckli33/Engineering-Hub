import { mergeCare, parseCare, type CareData } from './careCalendar';
import { lightLayoutKey, SHELF_IDS, type CabinetData } from './model';
import { checkCabinet } from './persistence';
import { parsePlantCatalogRecords } from './plantCatalogStorage';
import { plantColour } from './placement';
import type { PlantCatalogRecord } from './profiles';

const backupFormat = 'engineering-hub-plants';

export interface PlantGuideData {
  cabinet: CabinetData;
  catalog: readonly PlantCatalogRecord[];
  care: CareData;
}

export type PreparedPlantImport = { cabinet: CabinetData; format: 'cabinet' }
  | (PlantGuideData & { format: typeof backupFormat });

export function stringifyPlantBackup(data: PlantGuideData, now = new Date()) {
  const cabinet = checkCabinet(data.cabinet);
  return JSON.stringify({
    format: backupFormat,
    version: 1,
    exportedAt: now.toISOString(),
    cabinet,
    colours: Object.fromEntries([...new Set(cabinet.plants.map(({ species }) => species))].map((species) => [species, plantColour(species)])),
    catalog: data.catalog.filter((record) => record.exportable === true),
    care: parseCare(data.care),
  }, null, 2);
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Eine JSON-Sicherung für den Pflanzen-Guide wird erwartet.');
  return value as Record<string, unknown>;
}

export function parsePlantBackup(text: string): PreparedPlantImport {
  let decoded: unknown;
  try { decoded = JSON.parse(text.replace(/^\uFEFF/u, '')); } catch {
    throw new Error('Die Datei enthält kein gültiges JSON.');
  }
  const data = object(decoded);
  if (data.format === undefined) return { format: 'cabinet', cabinet: checkCabinet(data) };
  if (data.format !== backupFormat || data.version !== 1) throw new Error('Das Format oder die Version der Sicherung wird nicht unterstützt.');
  if (typeof data.exportedAt !== 'string' || !Number.isFinite(Date.parse(data.exportedAt))
    || new Date(data.exportedAt).toISOString() !== data.exportedAt) throw new Error('Das Exportdatum fehlt oder ist ungültig.');
  if (Object.keys(data).some((key) => !['format', 'version', 'exportedAt', 'cabinet', 'catalog', 'care', 'colours'].includes(key))) {
    throw new Error('Die Sicherung enthält unbekannte Felder.');
  }
  if (data.colours !== undefined && Object.values(object(data.colours)).some((colour) => typeof colour !== 'string' || !/^#[0-9a-f]{6}$/iu.test(colour))) {
    throw new Error('Die Sicherung enthält ungültige Sortenfarben.');
  }
  const catalog = parsePlantCatalogRecords(data.catalog);
  if (!catalog) throw new Error('Die Pflanzendatensätze fehlen oder enthalten ungültige oder doppelte Einträge.');
  return { format: backupFormat, cabinet: checkCabinet(data.cabinet), catalog, care: parseCare(data.care) };
}

export function preparePlantGuideData(current: PlantGuideData, incoming: PreparedPlantImport, mode: 'merge' | 'replace'): PlantGuideData {
  if (mode === 'replace') {
    return incoming.format === 'cabinet' ? { ...current, cabinet: incoming.cabinet }
      : { cabinet: incoming.cabinet, catalog: incoming.catalog, care: incoming.care };
  }

  const plants = new Map(current.cabinet.plants.map((plant) => [plant.id, plant]));
  for (const plant of incoming.cabinet.plants) {
    const existing = plants.get(plant.id);
    if (existing && existing.species !== plant.species) throw new Error(`Die Pflanzen-ID «${plant.id}» gehört in den beiden Dateien zu unterschiedlichen Sorten.`);
    if (existing) {
      const measurements = new Map(plant.measurements.map((measurement) => [measurement.siteKey, measurement]));
      for (const measurement of existing.measurements) measurements.set(measurement.siteKey, measurement);
      plants.set(plant.id, { ...existing, measurements: [...measurements.values()] });
    } else {
      plants.set(plant.id, plant);
    }
  }

  const cabinet = checkCabinet({ ...current.cabinet, ...mergeCabinetReadings(current.cabinet, incoming.cabinet), plants: [...plants.values()] });
  if (incoming.format === 'cabinet') return { ...current, cabinet };
  const catalog = new Map(incoming.catalog.map((record) => [record.id, record]));
  for (const record of current.catalog) catalog.set(record.id, record);
  return { cabinet, catalog: [...catalog.values()], care: mergeCare(current.care, incoming.care) };
}

function mergeMeasurements<T extends { distanceCm: number }>(existing: readonly T[], incoming: readonly T[]) {
  const merged = new Map(incoming.map((point) => [point.distanceCm, point]));
  for (const point of existing) merged.set(point.distanceCm, point);
  return [...merged.values()].sort((a, b) => a.distanceCm - b.distanceCm);
}

function mergeCabinetReadings(current: CabinetData, incoming: CabinetData) {
  const shelves = { ...current.shelves };
  const lamps = { ...current.lamps };
  for (const shelf of SHELF_IDS) {
    const before = shelves[shelf];
    const candidate = incoming.shelves[shelf];
    const previous = before.calibration;
    const next = candidate.calibration;
    const calibration = previous && next?.layoutKey === previous.layoutKey
      ? { ...previous, points: mergeMeasurements(previous.points, next.points) }
      : previous ?? (next?.layoutKey === lightLayoutKey(current, shelf) ? next : undefined);
    shelves[shelf] = {
      ...before, calibration,
      temperatureC: before.temperatureC ?? (before.heightCm === candidate.heightCm ? candidate.temperatureC : undefined),
      humidityPercent: before.humidityPercent ?? (before.heightCm === candidate.heightCm ? candidate.humidityPercent : undefined),
      airflow: before.airflow ?? (before.heightCm === candidate.heightCm ? candidate.airflow : undefined),
    };
  }
  for (const key of ['lamp-1', 'lamp-2'] as const) {
    const before = lamps[key];
    const candidate = incoming.lamps[key];
    if (before && candidate?.ppfdPoints && before.shelf === candidate.shelf && before.heightCm === candidate.heightCm && before.position === candidate.position) {
      lamps[key] = { ...before, ppfdPoints: mergeMeasurements(before.ppfdPoints ?? [], candidate.ppfdPoints) };
    }
  }
  return { shelves, lamps };
}

type DataWriters = {
  [Key in keyof PlantGuideData]: (value: PlantGuideData[Key]) => void | Promise<void>;
};

// Validate and build the full import before invoking this writer. Roll back committed stores on error.
export async function writePlantGuideData(current: PlantGuideData, next: PlantGuideData, writers: DataWriters) {
  const undo: (() => void | Promise<void>)[] = [];
  async function write<Key extends keyof PlantGuideData>(field: Key) {
    if (current[field] === next[field]) return;
    await writers[field](next[field]);
    undo.push(() => writers[field](current[field]));
  }
  try {
    await write('catalog');
    await write('care');
    await write('cabinet');
  } catch {
    const restored = await Promise.allSettled(undo.reverse().map((restore) => Promise.resolve().then(restore)));
    if (restored.some(({ status }) => status === 'rejected')) throw new Error('Der Browser hat den Import und Teile der Wiederherstellung abgebrochen. Verwende die vorbereitete JSON-Sicherung.');
    throw new Error('Der Browser konnte die Sicherung nicht speichern. Die vorherigen Daten wurden wiederhergestellt.');
  }
}
