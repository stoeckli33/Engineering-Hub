import { PLANT_SIZES, PROFILES } from './profiles';

export const SHELF_IDS = ['top', 'middle', 'bottom'] as const;
export const SPECIES_IDS = Object.keys(PROFILES) as SpeciesId[];
export const STAGES = ['young', 'growing', 'mature'] as const;
export const SHELF_WIDTH_CM = 60;
export const DEFAULT_SHELF_HEIGHT_CM = 60;

export type ShelfId = typeof SHELF_IDS[number];
export type SpeciesId = keyof typeof PROFILES;
export type Stage = typeof STAGES[number];

export interface LightPoint { distanceCm: number; lux: number }
export interface Shelf { heightCm: number; calibration?: { layoutKey: string; points: LightPoint[] } }
export interface Lamp { shelf: ShelfId; heightCm: number }

export interface PlantDraft {
  species: SpeciesId;
  stage: Stage;
  name?: string;
  heightCm?: number;
}

export interface Plant extends PlantDraft {
  id: string;
  shelf: ShelfId;
  variety?: string;
  watering?: string;
  humidity?: string;
  notes?: string;
  measurements: { siteKey: string; lux: number }[];
}

export interface CabinetData {
  version: 2;
  shelves: Record<ShelfId, Shelf>;
  lamps: { 'lamp-1': Lamp };
  plants: Plant[];
}

export function createCabinet(): CabinetData {
  return {
    version: 2,
    shelves: { top: { heightCm: DEFAULT_SHELF_HEIGHT_CM }, middle: { heightCm: DEFAULT_SHELF_HEIGHT_CM }, bottom: { heightCm: DEFAULT_SHELF_HEIGHT_CM } },
    lamps: { 'lamp-1': { shelf: 'top', heightCm: DEFAULT_SHELF_HEIGHT_CM - 2 } },
    plants: [],
  };
}

export function lampUnderside(data: CabinetData, shelf: ShelfId) {
  const levels = SHELF_IDS.slice(1, SHELF_IDS.indexOf(shelf) + 1);
  return levels.reduce((height, level) => height + data.shelves[level].heightCm, data.lamps['lamp-1'].heightCm);
}

export function estimatedLeafPosition(data: CabinetData, shelf: ShelfId, stage: Stage) {
  const underside = Math.min(lampUnderside(data, shelf), Number.MAX_VALUE);
  const usableHeight = Math.min(underside, data.shelves[shelf].heightCm);
  const size = PLANT_SIZES[stage];
  return {
    distanceCm: underside - Math.min(usableHeight, size.heightCm),
    distanceRangeCm: [underside - Math.min(usableHeight, size.rangeCm[1]), underside - Math.min(usableHeight, size.rangeCm[0])] as const,
  };
}

export function lightLayoutKey(data: CabinetData, shelf: ShelfId): string {
  return JSON.stringify([shelf, data.shelves[shelf].heightCm, [['roof-led', lampUnderside(data, shelf)]]]);
}

export function assessLight(lux: number | undefined, [minimum, maximum]: readonly [number, number]) {
  if (lux === undefined) return 'unknown';
  if (lux < minimum) return 'low';
  return lux > maximum ? 'high' : 'target';
}

function measurementSite(data: CabinetData, plant: Plant) {
  return JSON.stringify([lightLayoutKey(data, plant.shelf), plant.heightCm ?? null]);
}

export function recordLux(data: CabinetData, plant: Plant, lux: number | undefined): Plant {
  const siteKey = measurementSite(data, plant);
  const measurements = plant.measurements.filter((reading) => reading.siteKey !== siteKey);
  return { ...plant, measurements: lux === undefined ? measurements : [...measurements, { siteKey, lux }] };
}

export function interpolateLux(points: readonly LightPoint[], distance: number): number | undefined {
  const upper = points.findIndex(({ distanceCm }) => distanceCm >= distance);
  if (upper < 0) return undefined;
  const after = points[upper];
  if (after.distanceCm === distance) return after.lux;
  if (upper === 0) return undefined;
  const before = points[upper - 1];
  const proportion = (distance - before.distanceCm) / (after.distanceCm - before.distanceCm);
  return before.lux * (1 - proportion) + after.lux * proportion;
}

interface PlantLight {
  distanceCm?: number;
  lux?: number;
  source?: 'measured' | 'estimated';
  points: LightPoint[];
  missing?: string;
}

export function plantLight(data: CabinetData, plant: Plant): PlantLight {
  const { shelf, heightCm } = plant;
  const underside = lampUnderside(data, shelf);
  const calibration = data.shelves[shelf].calibration;
  const matchingCalibration = calibration?.layoutKey === lightLayoutKey(data, shelf);
  const points = matchingCalibration ? [...calibration.points].sort((a, b) => a.distanceCm - b.distanceCm) : [];
  const distanceCm = heightCm === undefined ? undefined : underside - heightCm;
  const measured = plant.measurements.find(({ siteKey }) => siteKey === measurementSite(data, plant));
  const geometryMissing = heightCm === undefined ? 'Pflanzenhöhe inklusive Topf ergänzen.' : undefined;

  if (measured) return { distanceCm, lux: measured.lux, source: 'measured', points, missing: geometryMissing || undefined };
  if (distanceCm === undefined) return { points, missing: geometryMissing };

  const lux = interpolateLux(points, distanceCm);
  if (lux !== undefined) return { distanceCm, lux, source: 'estimated', points };
  const missing = points.length
    ? 'Für diesen Blattabstand fehlt ein Luxmesswert oder eine passende Messreihe.'
    : 'Lux am Blatt messen oder eine Messreihe für diese Lampenanordnung hinterlegen.';
  return { distanceCm, points, missing };
}

export function placementIssue(data: CabinetData, shelf: ShelfId, heightCm?: number): string | undefined {
  if (heightCm === undefined) return;
  const { heightCm: shelfHeight } = data.shelves[shelf];
  if (!Number.isFinite(heightCm) || heightCm <= 0) return 'Die Pflanzenhöhe muss grösser als 0 cm sein.';
  if (heightCm > shelfHeight) return `Die Pflanze ist höher als das ${shelfHeight} cm hohe Fach.`;
  const underside = lampUnderside(data, shelf);
  if (shelf === 'top' && heightCm > underside) return `Die Pflanze reicht über die Lampenunterkante bei ${underside} cm.`;
}

type PlacementStatus = 'match' | 'unknown' | 'outside-target' | 'unfit';
interface PlacementOption { shelf: ShelfId; status: PlacementStatus; reason: string }
interface Placement { kind: 'auto' | 'manual' | 'none'; shelf?: ShelfId; options: PlacementOption[] }

export function evaluatePlacement(data: CabinetData, draft: PlantDraft): Placement {
  const [minimum, maximum] = PROFILES[draft.species].targetLux;
  const options = SHELF_IDS.map((shelf): PlacementOption => {
    const reason = placementIssue(data, shelf, draft.heightCm);
    if (reason) return { shelf, status: 'unfit', reason };
    const light = plantLight(data, { ...draft, shelf, id: '', measurements: [] });
    const lux = draft.heightCm === undefined
      ? interpolateLux(light.points, estimatedLeafPosition(data, shelf, draft.stage).distanceCm)
      : light.lux;
    if (lux === undefined) return { shelf, status: 'unknown', reason: 'Luxmesswert oder passende Messreihe fehlt.' };
    return assessLight(lux, [minimum, maximum]) === 'target'
      ? { shelf, status: 'match', reason: 'Die Beleuchtungsstärke liegt im Zielbereich.' }
      : { shelf, status: 'outside-target', reason: `Geschätzt ${Math.round(lux)} lx. Zielbereich ${minimum}–${maximum} lx.` };
  });
  const preferred = options.find(({ status }) => status === 'match');
  if (preferred) return { kind: 'auto', shelf: preferred.shelf, options };
  return { kind: options.some(({ status }) => status !== 'unfit') ? 'manual' : 'none', options };
}
