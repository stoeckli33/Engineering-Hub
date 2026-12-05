import { PROFILES } from './profiles';

export const SHELF_IDS = ['top', 'middle', 'bottom'] as const;
export const LAMP_IDS = ['lamp-1', 'lamp-2'] as const;
export const SPECIES_IDS = ['monstera', 'alocasia', 'pothos'] as const;
export const STAGES = ['young', 'growing', 'mature'] as const;

export type ShelfId = typeof SHELF_IDS[number];
export type LampId = typeof LAMP_IDS[number];
export type SpeciesId = typeof SPECIES_IDS[number];
export type Stage = typeof STAGES[number];

export interface LightPoint { distanceCm: number; lux: number }
export interface Shelf { heightCm: number; capacity: number; calibration?: { layoutKey: string; points: LightPoint[] } }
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
  version: 1;
  shelves: Record<ShelfId, Shelf>;
  lamps: Record<LampId, Lamp>;
  plants: Plant[];
}

export function createCabinet(): CabinetData {
  return {
    version: 1,
    shelves: { top: { heightCm: 40, capacity: 3 }, middle: { heightCm: 45, capacity: 3 }, bottom: { heightCm: 55, capacity: 3 } },
    lamps: { 'lamp-1': { shelf: 'top', heightCm: 37 }, 'lamp-2': { shelf: 'middle', heightCm: 42 } },
    plants: [],
  };
}

function shelfLamps(data: CabinetData, shelf: ShelfId) {
  return LAMP_IDS.filter((id) => data.lamps[id].shelf === shelf);
}

function lampUnderside(data: CabinetData, shelf: ShelfId) {
  const heights = shelfLamps(data, shelf).map((id) => data.lamps[id].heightCm);
  return heights.length ? Math.min(...heights) : undefined;
}

export function lightLayoutKey(data: CabinetData, shelf: ShelfId): string {
  return JSON.stringify([shelf, data.shelves[shelf].heightCm, shelfLamps(data, shelf).map((id) => [id, data.lamps[id].heightCm])]);
}

function measurementSite(data: CabinetData, plant: Plant) {
  return JSON.stringify([lightLayoutKey(data, plant.shelf), plant.heightCm ?? null]);
}

export function recordLux(data: CabinetData, plant: Plant, lux: number | undefined): Plant {
  const siteKey = measurementSite(data, plant);
  const measurements = plant.measurements.filter((reading) => reading.siteKey !== siteKey);
  return { ...plant, measurements: lux === undefined ? measurements : [...measurements, { siteKey, lux }] };
}

function interpolate(points: LightPoint[], distance: number): number | undefined {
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
  const distanceCm = underside === undefined || heightCm === undefined ? undefined : underside - heightCm;
  const measured = plant.measurements.find(({ siteKey }) => siteKey === measurementSite(data, plant));
  const geometryMissing = [heightCm === undefined ? 'Pflanzenhöhe inklusive Topf ergänzen.' : '',
    underside === undefined ? 'Dieser Etage ist keine Lampe zugeordnet.' : ''].filter(Boolean).join(' ');

  if (measured) return { distanceCm, lux: measured.lux, source: 'measured', points, missing: geometryMissing || undefined };
  if (distanceCm === undefined) return { points, missing: geometryMissing };

  const lux = interpolate(points, distanceCm);
  if (lux !== undefined) return { distanceCm, lux, source: 'estimated', points };
  const missing = points.length
    ? 'Für diesen Blattabstand fehlt ein Luxmesswert oder eine passende Messreihe.'
    : 'Lux am Blatt messen oder eine Messreihe für diese Lampenanordnung hinterlegen.';
  return { distanceCm, points, missing };
}

export function placementCapacity(data: CabinetData, shelf: ShelfId, heightCm?: number, excludedId?: string): { free: number; reason?: string } {
  const { capacity, heightCm: shelfHeight } = data.shelves[shelf];
  const free = capacity - data.plants.filter((plant) => plant.shelf === shelf && plant.id !== excludedId).length;
  if (free <= 0) return { free, reason: 'Kein freier Stellplatz.' };
  if (heightCm === undefined) return { free };
  if (!Number.isFinite(heightCm) || heightCm <= 0) return { free, reason: 'Die Pflanzenhöhe muss grösser als 0 cm sein.' };
  if (heightCm > shelfHeight) return { free, reason: `Die Pflanze ist höher als das ${shelfHeight} cm hohe Fach.` };
  const underside = lampUnderside(data, shelf);
  if (underside !== undefined && heightCm >= underside) return { free, reason: `Die Pflanze erreicht die Lampenunterkante bei ${underside} cm.` };
  return { free };
}

type PlacementStatus = 'match' | 'unknown' | 'unfit';
interface PlacementOption { shelf: ShelfId; status: PlacementStatus; reason: string; free: number }
interface Placement { kind: 'auto' | 'manual' | 'none'; shelf?: ShelfId; options: PlacementOption[] }

export function evaluatePlacement(data: CabinetData, draft: PlantDraft): Placement {
  const [minimum, maximum] = PROFILES[draft.species].targetLux;
  const options = SHELF_IDS.map((shelf): PlacementOption => {
    const { free, reason } = placementCapacity(data, shelf, draft.heightCm);
    if (reason) return { shelf, free, status: 'unfit', reason };
    const light = plantLight(data, { ...draft, shelf, id: '', measurements: [] });
    if (light.lux === undefined) return { shelf, free, status: 'unknown', reason: light.missing ?? 'Lichtdaten fehlen.' };
    return light.lux >= minimum && light.lux <= maximum
      ? { shelf, free, status: 'match', reason: 'Die Beleuchtungsstärke liegt im Zielbereich.' }
      : { shelf, free, status: 'unfit', reason: `Geschätzt ${Math.round(light.lux)} lx. Zielbereich ${minimum}–${maximum} lx.` };
  });
  const preferred = options.filter(({ status }) => status === 'match').reduce<PlacementOption | undefined>((best, option) =>
    !best || option.free > best.free ? option : best, undefined);
  if (preferred) return { kind: 'auto', shelf: preferred.shelf, options };
  return { kind: options.some(({ status }) => status === 'unknown') ? 'manual' : 'none', options };
}
