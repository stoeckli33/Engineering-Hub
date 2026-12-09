import { normalizePlantText, plantProfiles } from './profiles';
import { PLANT_CATALOG_VERSION, type PlantCatalogRecord } from './plantCatalogTypes';

export interface PlantOnlineProvider {
  name: string;
  search(query: string, signal?: AbortSignal): Promise<readonly PlantCatalogRecord[]>;
}

const backboneKey = 'd7dddbf4-2cf0-4f39-9b2a-bb099caae36c';
const backboneCitation = 'GBIF Secretariat (2023) · GBIF Backbone Taxonomy';

type GbifSuggestion = { key?: unknown; nubKey?: unknown; speciesKey?: unknown; datasetKey?: unknown; kingdom?: unknown;
  rank?: unknown; canonicalName?: unknown; scientificName?: unknown; status?: unknown; taxonomicStatus?: unknown; genus?: unknown; species?: unknown };

function gbifRecord(row: unknown): PlantCatalogRecord | undefined {
  if (!row || typeof row !== 'object') return;
  const hit = row as GbifSuggestion;
  const { key, nubKey, datasetKey, kingdom, rank, canonicalName, scientificName, genus } = hit;
  if (typeof key !== 'number' || !Number.isSafeInteger(key) || key <= 0 || (datasetKey !== backboneKey && key !== nubKey) || kingdom !== 'Plantae'
    || rank !== 'SPECIES' || typeof canonicalName !== 'string' || canonicalName.length > 200 || typeof genus !== 'string') return;
  const status = hit.status ?? hit.taxonomicStatus;
  if (status !== 'ACCEPTED' && status !== 'SYNONYM') return;
  const name = status === 'SYNONYM' ? hit.species : canonicalName;
  const acceptedKey = status === 'SYNONYM' ? hit.speciesKey : key;
  if (typeof name !== 'string' || !name.startsWith(`${genus} `) || name.length > 200 || typeof acceptedKey !== 'number' || !Number.isSafeInteger(acceptedKey) || acceptedKey <= 0) return;
  return {
    id: `catalog-gbif-${acceptedKey}`, name, scientificName: name, genus, speciesName: name.slice(genus.length + 1),
    aliases: [canonicalName, scientificName].filter((alias): alias is string => typeof alias === 'string' && alias !== name),
    identification: 'Botanischer Artname aus der GBIF-Referenz. Pflegewerte und die Herkunft möglicher Handelslinien bleiben offen.',
    quality: 'evidenced', lightRequirements: { quality: 'unknown' }, version: PLANT_CATALOG_VERSION, exportable: true,
    researchedAt: new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Zurich' }).format(new Date()),
    sources: [
      { label: `GBIF · ${name}`, url: `https://www.gbif.org/species/${acceptedKey}`, kind: 'botanical', license: 'CC BY 4.0' },
      { label: backboneCitation, url: 'https://doi.org/10.15468/39omei', kind: 'botanical', license: 'CC BY 4.0' },
    ],
  };
}

export const gbifPlantProvider: PlantOnlineProvider = {
  name: 'GBIF',
  async search(query, signal) {
    const url = new URL('https://api.gbif.org/v1/species/suggest');
    url.search = new URLSearchParams({ q: query, rank: 'SPECIES', datasetKey: backboneKey, limit: '12' }).toString();
    const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (response.status === 429) throw new Error('GBIF begrenzt die Anzahl der Anfragen. Versuche es später erneut.');
    if (!response.ok) throw new Error('GBIF ist momentan nicht erreichbar.');
    const data: unknown = await response.json();
    if (!Array.isArray(data)) throw new Error('GBIF hat keine auswertbare Antwort geliefert.');
    return data.flatMap((row) => { const record = gbifRecord(row); return record ? [record] : []; });
  },
};

export async function searchPlantOnline(query: string, signal?: AbortSignal, provider: PlantOnlineProvider = gbifPlantProvider) {
  const cleaned = query.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 3 || cleaned.length > 120) throw new Error('Gib einen Pflanzennamen mit 3 bis 120 Zeichen ein.');
  if (globalThis.navigator?.onLine === false) throw new Error('Die Online-Suche benötigt eine Internetverbindung. Lokale Suche und Import sind verfügbar.');
  let results: readonly PlantCatalogRecord[];
  try { results = await provider.search(cleaned, signal); }
  catch (error) {
    if (signal?.aborted) throw error;
    if (error instanceof TypeError) throw new Error('Die Online-Quelle ist derzeit nicht erreichbar. Lokale Suche und Import sind verfügbar.');
    throw error;
  }
  const names = new Set(plantProfiles().filter((profile) => !profile.cultivar).map(({ scientificName }) => normalizePlantText(scientificName)));
  return results.filter((record) => {
    const normalized = normalizePlantText(record.scientificName ?? record.name);
    if (names.has(normalized)) return false;
    names.add(normalized);
    return true;
  });
}
