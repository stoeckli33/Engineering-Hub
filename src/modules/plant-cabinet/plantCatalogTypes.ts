export const PLANT_CATALOG_VERSION = 1;

export function isImportedPlantId(value: unknown): value is string {
  return typeof value === 'string' && /^catalog-[a-z0-9][a-z0-9-]{0,99}$/.test(value);
}

export const DATA_QUALITY = {
  evidenced: 'Belegt', derived: 'Abgeleitet', estimated: 'Geschätzt', unknown: 'Unbekannt',
} as const;

export type DataQuality = keyof typeof DATA_QUALITY;
export type SourceKind = 'botanical' | 'extension' | 'horticulture' | 'specialist' | 'user';
export const SOURCE_KIND: Record<SourceKind, string> = {
  botanical: 'Botanische Referenz', extension: 'Fachliche Beratung', horticulture: 'Gartenbau-Fachquelle',
  specialist: 'Handels- oder Züchterquelle', user: 'Eigener Nachweis',
};

export interface PlantSource {
  label: string;
  url: string;
  kind: SourceKind;
  license?: string;
}

export type Range = readonly [number, number];
export type TargetRange = readonly [number, number, number];

export interface PlantLightRequirements {
  ppfd?: TargetRange;
  dli?: Range;
  hours?: Range;
  quality: DataQuality;
  sensitivity?: string;
  origin?: string;
}

export interface PlantClimate {
  temperatureC?: TargetRange;
  humidityPercent?: TargetRange;
  circulation?: string;
  quality: DataQuality;
  origin?: string;
}

export interface PlantCare {
  substrateGroup?: 'aroid' | 'moisture' | 'epiphyte' | 'succulent' | 'standard';
  moisture?: 'even' | 'moderate' | 'dry';
  drying?: string;
  selfWatering?: string;
  substrate?: string;
  drainage?: string;
  fertilising?: string;
  repotting?: string;
  pests?: readonly string[];
  mistakes?: readonly string[];
  toxicity?: string;
  quality?: DataQuality;
}

export interface PlantCatalogRecord {
  id: string;
  name: string;
  shortName?: string;
  scientificName?: string;
  genus?: string;
  speciesName?: string;
  cultivar?: string;
  aliases?: readonly string[];
  sourceProfile?: string;
  identification?: string;
  quality: DataQuality;
  variegation?: string;
  growth?: string;
  growthForm?: string;
  cabinetFit?: string;
  climbingSupport?: boolean;
  light?: string;
  watering?: string;
  humidity?: string;
  tip?: string;
  lightRequirements?: PlantLightRequirements;
  climate?: PlantClimate;
  care?: PlantCare;
  sources: readonly PlantSource[];
  researchedAt?: string;
  version: number;
  exportable?: boolean;
}
