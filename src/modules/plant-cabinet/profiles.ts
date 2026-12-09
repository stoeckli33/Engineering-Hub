import type { ShelfId, Stage } from './model';
import { SEED_PLANTS } from './plantCatalogData';
import { PLANT_CATALOG_VERSION, type PlantCatalogRecord } from './plantCatalogTypes';

export type { PlantCatalogRecord, PlantSource, DataQuality } from './plantCatalogTypes';

interface BotanicalStyle {
  habit: 'monstera' | 'adansonii' | 'arrow' | 'velvet' | 'vine' | 'rosette';
  palette: readonly [string, string, string];
  pattern?: 'cream' | 'lime' | 'gold' | 'marble';
  vein?: string;
  stem?: string;
}

interface Care {
  targetLux: readonly [number, number];
  watering: string;
  humidity: string;
  light: string;
  difficulty: 'Leicht' | 'Mittel' | 'Anspruchsvoll';
  tip: string;
  source: { label: string; url: string };
}

interface SpeciesProfile extends Care {
  name: string;
  shortName: string;
  scientificName: string;
  art: BotanicalStyle;
}

export const SHELF_LABELS = { top: 'Oben', middle: 'Mitte', bottom: 'Unten' } satisfies Record<ShelfId, string>;
// The stored stage keys also identify the three illustration sizes in existing backups.
export const PLANT_SIZES = {
  young: { label: 'Klein', heightCm: 10, rangeCm: [0, 15] },
  growing: { label: 'Mittel', heightCm: 20, rangeCm: [15, 25] },
  mature: { label: 'Gross', heightCm: 30, rangeCm: [25, 35] },
} as const satisfies Record<Stage, { label: string; heightCm: number; rangeCm: readonly [number, number] }>;
export const LAMP_NAME = 'Cosmorrow LED · 20 W · 24 V DC · 6500 K · 50 cm';
export const LAMP_SOURCE = 'https://www.secretjardin.com/wp-content/uploads/2023/09/20230905-COP-BULBS-DATASHEET.pdf';
export const CABINET_SOURCE = 'https://www.ikea.com/ch/de/p/rudsta-vitrine-anthrazit-50450137/';
export const LIGHT_GUIDE = 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/lighting-for-indoor-plants';
export const LOW_LIGHT_GUIDE = 'https://gardeningsolutions.ifas.ufl.edu/plants/houseplants/light-for-houseplants/';

// Approximate cabinet planning bands, based on general indoor-light categories.
const monstera: Care = {
  targetLux: [2700, 10800],
  watering: 'Prüfe die Erde etwa wöchentlich. Giesse, sobald die obersten Zentimeter trocken sind, und lass das Wasser ablaufen.',
  humidity: 'Mittlere bis hohe Luftfeuchte.', light: 'Hell und indirekt. Vor direkter Mittagssonne schützen.',
  difficulty: 'Leicht', tip: 'Eine Kletterstütze gibt den Trieben Halt. Junge Blätter entwickeln ihre Einschnitte erst mit der Zeit.',
  source: { label: 'RHS · Monstera', url: 'https://www.rhs.org.uk/plants/swiss-cheese-plants/how-to-grow-swiss-cheese-plants' },
};
const alocasia: Care = {
  targetLux: [2700, 10800],
  watering: 'Prüfe die Erde im Wachstum alle paar Tage. Giesse bei angetrockneter Oberfläche, in der Ruhephase seltener.',
  humidity: 'Mittlere bis hohe Luftfeuchte bei Luftbewegung.', light: 'Hell und indirekt. Vor direkter Sonne schützen.',
  difficulty: 'Anspruchsvoll', tip: 'Warm und zugluftgeschützt aufstellen. Stehendes Wasser im Übertopf abgiessen.',
  source: { label: 'RHS · Alocasia', url: 'https://www.rhs.org.uk/plants/alocasia/growing-guide' },
};
const philodendron: Care = {
  targetLux: [2700, 10800], watering: 'Prüfe die Erde etwa wöchentlich. Erst giessen, wenn die oberen Zentimeter trocken sind.',
  humidity: 'Durchschnittliche bis leicht erhöhte Luftfeuchte.', light: 'Indirektes Licht. An einem hellen Standort wächst die Pflanze kompakter.',
  difficulty: 'Leicht', tip: 'Kletternde Triebe kannst du an einer Stütze hochleiten.',
  source: { label: 'RHS · Philodendron', url: 'https://www.rhs.org.uk/plants/philodendron/growing-guide' },
};
const pothos: Care = {
  targetLux: [1100, 5400], watering: 'Prüfe die Erde etwa wöchentlich. Erst wieder giessen, wenn die obersten zwei Zentimeter Substrat trocken sind.',
  humidity: 'Übliche Raumluft reicht meist aus.', light: 'Hell und indirekt. Im Halbschatten wächst sie langsamer.',
  difficulty: 'Leicht', tip: 'Bei langen, kahlen Trieben kannst du die Triebspitzen einkürzen. So bleibt die Pflanze kompakter.',
  source: { label: 'RHS · Efeutute', url: 'https://www.rhs.org.uk/plants/epipremnum/growing-guide' },
};

function profile(care: Care, name: string, scientificName: string, art: BotanicalStyle, personal?: Partial<Care> & { shortName?: string }): SpeciesProfile {
  const shortName = personal?.shortName ?? name.match(/«([^»]+)»/)?.[1] ?? name;
  return { ...care, ...personal, name, shortName, scientificName, art };
}

const legacyProfiles = {
  monstera: profile(monstera, 'Monstera deliciosa', 'Monstera deliciosa', { habit: 'monstera', palette: ['#90ae57', '#527b40', '#214d33'] }, { shortName: 'Deliciosa' }),
  'monstera-adansonii': profile(monstera, 'Monstera adansonii', 'Monstera adansonii', { habit: 'adansonii', palette: ['#a6bc61', '#5b8346', '#2c5940'] },
    { shortName: 'Adansonii', tip: 'Die Art wächst schlanker als M. deliciosa. Leite ihre Triebe nach oben oder lass sie über den Topfrand hängen.' }),
  'monstera-variegata': profile(monstera, 'Monstera deliciosa «Variegata»', 'Monstera deliciosa ‘Variegata’', { habit: 'monstera', palette: ['#89a971', '#567f54', '#254e38'], pattern: 'cream' },
    { difficulty: 'Mittel', tip: 'Achte auf einen hellen, gefilterten Standort. Die weissen Blattflächen sind empfindlich gegen direkte Sonne.' }),
  alocasia: profile(alocasia, 'Alocasia', 'Alocasia spp.', { habit: 'arrow', palette: ['#86a071', '#4b6c49', '#294839'], vein: '#bdcfa1' }),
  'alocasia-polly': profile(alocasia, 'Alocasia «Polly»', 'Alocasia × amazonica ‘Polly’', { habit: 'arrow', palette: ['#5c896d', '#315241', '#162f2b'], vein: '#d2ddd2' }),
  'alocasia-black-velvet': profile(alocasia, 'Alocasia «Black Velvet»', 'Alocasia reginula ‘Black Velvet’', { habit: 'velvet', palette: ['#687c6c', '#35463d', '#1c2a28'], vein: '#d7e2d5' },
    { tip: 'Das kompakte Laub braucht wenig Platz. Substrat luftig halten und sparsam giessen, sobald das Wachstum nachlässt.' }),
  'alocasia-zebrina': profile(alocasia, 'Alocasia zebrina', 'Alocasia zebrina', { habit: 'arrow', palette: ['#a6b875', '#668754', '#2d5639'], stem: '#bcaa73', vein: '#a7bd83' }, { shortName: 'Zebrina' }),
  'philodendron-heartleaf': profile(philodendron, 'Philodendron hederaceum', 'Philodendron hederaceum', { habit: 'vine', palette: ['#8eab69', '#507952', '#28563b'] }, { shortName: 'Hederaceum' }),
  'philodendron-brasil': profile(philodendron, 'Philodendron «Brasil»', 'Philodendron hederaceum ‘Brasil’', { habit: 'vine', palette: ['#81a45f', '#487349', '#26543d'], pattern: 'lime' }),
  'philodendron-imperial-red': profile(philodendron, 'Philodendron «Imperial Red»', 'Philodendron ‘Imperial Red’', { habit: 'rosette', palette: ['#a07063', '#5a5141', '#322f2d'], stem: '#925a61', vein: '#cf8c83' },
    { tip: 'Lass ringsum Platz für die Blattrosette. Junge Blätter sind rötlicher als ältere.' }),
  pothos: profile(pothos, 'Goldene Efeutute', 'Epipremnum aureum', { habit: 'vine', palette: ['#9eb75c', '#5f8546', '#365e3e'], pattern: 'gold' }, { shortName: 'Efeutute' }),
  'pothos-marble-queen': profile(pothos, 'Efeutute «Marble Queen»', 'Epipremnum aureum ‘Marble Queen’', { habit: 'vine', palette: ['#a8ba82', '#668c5a', '#3b6446'], pattern: 'marble' },
    { difficulty: 'Mittel', tip: 'Viel indirektes Licht unterstützt das Wachstum der hell gemusterten Blätter.' }),
  'pothos-neon': profile(pothos, 'Efeutute «Neon»', 'Epipremnum aureum ‘Neon’', { habit: 'vine', palette: ['#d6e883', '#9dbb45', '#608f36'], vein: '#ecf2a7' }),
};

export type PlantProfile = SpeciesProfile & PlantCatalogRecord;

const defaultArt: BotanicalStyle = { habit: 'rosette', palette: ['#88a972', '#517449', '#294333'] };
const unknownSource = { label: 'Keine Pflegequelle hinterlegt', url: '' };

function createProfile(record: PlantCatalogRecord): PlantProfile {
  const key = record.sourceProfile ?? record.id;
  const base = Object.hasOwn(legacyProfiles, key) ? legacyProfiles[key as keyof typeof legacyProfiles] : undefined;
  const care = record.care;
  const hasCare = care !== undefined;
  const [minimum, , maximum] = record.lightRequirements?.ppfd ?? [];
  const source = record.sources[0] ?? base?.source ?? unknownSource;
  return {
    ...record,
    shortName: record.shortName ?? (record.id === key ? base?.shortName : undefined) ?? record.name.replace(/^.+«([^»]+)»$/, '$1'),
    scientificName: record.scientificName ?? base?.scientificName ?? '',
    art: base?.art ?? defaultArt,
    difficulty: base?.difficulty ?? (care?.moisture === 'even' ? 'Mittel' : 'Leicht'),
    targetLux: base?.targetLux ?? (minimum !== undefined && maximum !== undefined ? [Math.round(minimum / 0.015), Math.round(maximum / 0.015)] : [0, 0]),
    watering: record.watering ?? (record.id === key ? base?.watering : undefined) ?? (hasCare ? care?.drying : undefined) ?? 'Keine geprüfte Angabe.',
    humidity: record.humidity ?? (record.id === key ? base?.humidity : undefined) ?? 'Keine geprüfte Angabe.',
    light: record.light ?? (record.lightRequirements?.ppfd ? 'Gefiltertes Licht gemäss geschätztem Vitrinenbereich.' : undefined)
      ?? (record.id === key ? base?.light : undefined) ?? 'Keine geprüfte Angabe.',
    tip: record.tip ?? (record.id === key ? base?.tip : undefined) ?? '',
    source,
  };
}

const seedProfiles = SEED_PLANTS.map(createProfile);
export const SEEDED_PLANT_COUNT = seedProfiles.length;
export const PROFILES: Record<string, PlantProfile> = Object.assign(Object.create(null) as Record<string, PlantProfile>,
  Object.fromEntries(seedProfiles.map((record) => [record.id, record])));

let catalogEntries: readonly PlantProfile[] = seedProfiles;

export function plantProfiles() { return catalogEntries; }

export function setImportedPlantProfiles(records: readonly PlantCatalogRecord[]) {
  for (const entry of catalogEntries) if (entry.id.startsWith('catalog-')) delete PROFILES[entry.id];
  const imported = records.map(createProfile);
  for (const entry of imported) PROFILES[entry.id] = entry;
  catalogEntries = [...seedProfiles, ...imported];
}

export function hasPlantProfile(id: string) { return Object.hasOwn(PROFILES, id); }

export function getPlantProfile(id: string) {
  return PROFILES[id] ?? createProfile({ id, name: 'Unbekannte Pflanze', quality: 'unknown', sources: [], version: PLANT_CATALOG_VERSION });
}

export function normalizePlantText(value: string) {
  return value.toLocaleLowerCase('de-CH').replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function searchPlantProfiles(query: string, profiles = plantProfiles()) {
  const normalized = normalizePlantText(query);
  const tokens = normalized.split(/\s+/);
  const joined = normalized.replace(/ /g, '');
  return profiles.map((profile) => {
    const names = [profile.name, profile.scientificName, profile.shortName, profile.genus, profile.cultivar, ...(profile.aliases ?? [])]
      .filter((value): value is string => !!value).map(normalizePlantText);
    const score = !normalized ? 1 : names.includes(normalized) ? 4 : names.some((name) => name.startsWith(normalized)) ? 3
      : names.some((name) => name.replace(/ /g, '').includes(joined)) ? 2 : tokens.every((token) => names.some((name) => name.includes(token))) ? 1 : 0;
    return { profile, score };
  }).filter(({ score }) => score).sort((a, b) => b.score - a.score || a.profile.name.localeCompare(b.profile.name, 'de-CH')).map(({ profile }) => profile);
}
