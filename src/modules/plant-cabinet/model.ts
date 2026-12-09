import { PLANT_SIZES, PROFILES } from './profiles';
import { dailyLightIntegral, fixtureDistance, fixtureLighting, hasPotentialShade, totalPlantHeight } from './cabinetLighting';
import { LUX_PER_PPFD } from './lampLightEstimate';

export const SHELF_IDS = ['top', 'middle', 'bottom'] as const;
export const SPECIES_IDS = Object.keys(PROFILES) as SpeciesId[];
export const STAGES = ['young', 'growing', 'mature'] as const;
export const SHELF_WIDTH_CM = 60;
export const DEFAULT_SHELF_HEIGHT_CM = 60;

export type ShelfId = typeof SHELF_IDS[number];
export type SpeciesId = keyof typeof PROFILES;
export type Stage = typeof STAGES[number];

export interface LightPoint { distanceCm: number; lux: number }
export interface Shelf { heightCm: number; temperatureC?: number; humidityPercent?: number; airflow?: 'low' | 'moderate' | 'high'; calibration?: { layoutKey: string; points: LightPoint[] } }
export interface Lamp { shelf: ShelfId; heightCm: number; position?: number; hours?: number; ppfdPoints?: { distanceCm: number; ppfd: number }[] }

export interface PlantDraft {
  species: SpeciesId;
  stage: Stage;
  name?: string;
  heightCm?: number;
  potHeightCm?: number;
  position?: number;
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
  lamps: { 'lamp-1': Lamp; 'lamp-2'?: Lamp };
  defaultFootprintCm?: number;
  plants: Plant[];
}

export function createCabinet(): CabinetData {
  return {
    version: 2,
    shelves: { top: { heightCm: DEFAULT_SHELF_HEIGHT_CM }, middle: { heightCm: DEFAULT_SHELF_HEIGHT_CM }, bottom: { heightCm: DEFAULT_SHELF_HEIGHT_CM } },
    lamps: { 'lamp-1': { shelf: 'top', heightCm: DEFAULT_SHELF_HEIGHT_CM - 2, position: 0.3, hours: 12 },
      'lamp-2': { shelf: 'top', heightCm: DEFAULT_SHELF_HEIGHT_CM - 2, position: 0.7, hours: 12 } },
    plants: [],
  };
}

export function lampUnderside(data: CabinetData, shelf: ShelfId) {
  const above = Object.values(data.lamps).flatMap((lamp) => fixtureDistance(data, lamp, shelf) ?? []);
  return above.length ? Math.min(...above) : data.shelves[shelf].heightCm;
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
  const primary = data.lamps['lamp-1'];
  const underside = lampUnderside(data, shelf);
  const legacy = !data.lamps['lamp-2'] && primary.shelf === 'top' && primary.position === undefined;
  const layout = Object.values(data.lamps).map((lamp) => [lamp.shelf, lamp.heightCm, lamp.position ?? 0.5]);
  return JSON.stringify([shelf, data.shelves[shelf].heightCm, legacy ? [['roof-led', underside]] : [['fixture-layout', underside, layout]]]);
}

function historicalLayoutKey(data: CabinetData, shelf: ShelfId) {
  if (Object.values(data.lamps).some((lamp) => lamp.position !== undefined)) return undefined;
  const assigned = Object.entries(data.lamps).flatMap(([id, lamp]) => lamp.shelf === shelf ? [[id, lamp.heightCm]] : []);
  return assigned.length ? JSON.stringify([shelf, data.shelves[shelf].heightCm, assigned]) : undefined;
}

export function assessLight(lux: number | undefined, [minimum, maximum]: readonly [number, number]) {
  if (lux === undefined) return 'unknown';
  if (lux < minimum) return 'low';
  return lux > maximum ? 'high' : 'target';
}

function measurementSite(data: CabinetData, plant: Plant) {
  const base = [lightLayoutKey(data, plant.shelf), totalPlantHeight(plant) ?? null];
  return JSON.stringify(plant.position === undefined ? base : [...base, plant.position]);
}

function historicalMeasurementSite(data: CabinetData, plant: Plant) {
  if (plant.position !== undefined) return undefined;
  const layout = historicalLayoutKey(data, plant.shelf);
  return layout && JSON.stringify([layout, totalPlantHeight(plant) ?? null]);
}

export function recordLux(data: CabinetData, plant: Plant, lux: number | undefined): Plant {
  const siteKey = measurementSite(data, plant);
  const oldSiteKey = historicalMeasurementSite(data, plant);
  const measurements = plant.measurements.filter((reading) => reading.siteKey !== siteKey && reading.siteKey !== oldSiteKey);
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
  ppfd?: number;
  dli?: number;
  photoperiodHours?: number;
  ppfdSource?: 'lux-conversion' | 'calibration' | 'model';
  shadeEstimated?: boolean;
}

export function plantLight(data: CabinetData, plant: Plant): PlantLight {
  const { shelf } = plant;
  const heightCm = totalPlantHeight(plant);
  const underside = lampUnderside(data, shelf);
  const calibration = data.shelves[shelf].calibration;
  const previousLayout = historicalLayoutKey(data, shelf);
  const matchingCalibration = calibration && (calibration.layoutKey === lightLayoutKey(data, shelf) || calibration.layoutKey === previousLayout);
  const points = matchingCalibration ? [...calibration.points].sort((a, b) => a.distanceCm - b.distanceCm) : [];
  const fixtures = heightCm === undefined ? [] : fixtureLighting(data, shelf, heightCm, plant.position);
  const distanceCm = heightCm === undefined ? undefined : fixtures.length ? Math.min(...fixtures.map((lamp) => lamp.distanceCm)) : underside - heightCm;
  const site = measurementSite(data, plant);
  const previousSite = historicalMeasurementSite(data, plant);
  const measured = plant.measurements.find(({ siteKey }) => siteKey === site)
    ?? plant.measurements.find(({ siteKey }) => siteKey === previousSite);
  const geometryMissing = heightCm === undefined ? 'Pflanzenhöhe inklusive Topf ergänzen.' : undefined;

  const measuredLux = measured?.lux ?? (distanceCm === undefined ? undefined : interpolateLux(points, distanceCm));
  const shadeEstimated = measuredLux === undefined && hasPotentialShade(data, plant) && fixtures.some(({ measured }) => !measured);
  const active = fixtures.filter(({ hours }) => hours > 0).map((fixture) => ({ ...fixture,
    ppfd: fixture.ppfd * (shadeEstimated && !fixture.measured ? 0.85 : 1) }));
  const modelTotal = active.reduce((sum, lamp) => sum + lamp.ppfd, 0);
  const ppfd = measuredLux === undefined ? fixtures.length ? modelTotal : undefined : measuredLux / LUX_PER_PPFD;
  const photoperiodHours = fixtures.length ? Math.max(...fixtures.map(({ hours }) => hours)) : undefined;
  const dli = active.length && measuredLux !== undefined && modelTotal === 0
    ? dailyLightIntegral([{ ppfd: ppfd!, hours: photoperiodHours! }])
    : fixtures.length ? dailyLightIntegral(active.map(({ ppfd: value, hours }) => ({ ppfd: measuredLux !== undefined && modelTotal > 0 ? value * ppfd! / modelTotal : value, hours }))) : undefined;
  const lightData = { ppfd, dli, photoperiodHours, shadeEstimated, ppfdSource: ppfd === undefined ? undefined
    : measuredLux !== undefined ? 'lux-conversion' as const : fixtures.every(({ measured }) => measured) ? 'calibration' as const : 'model' as const };
  if (measured) return { ...lightData, distanceCm, lux: measured.lux, source: 'measured', points, missing: geometryMissing || undefined };
  if (distanceCm === undefined) return { points, missing: geometryMissing };

  if (measuredLux !== undefined) return { ...lightData, distanceCm, lux: measuredLux, source: 'estimated', points };
  const missing = points.length
    ? 'Für diesen Blattabstand fehlt ein Luxmesswert oder eine passende Messreihe.'
    : 'Lux am Blatt messen oder eine Messreihe für diese Lampenanordnung hinterlegen.';
  return { ...lightData, distanceCm, points, missing };
}

export function placementIssue(data: CabinetData, shelf: ShelfId, heightCm?: number): string | undefined {
  if (heightCm === undefined) return;
  const { heightCm: shelfHeight } = data.shelves[shelf];
  if (!Number.isFinite(heightCm) || heightCm <= 0) return 'Die Pflanzenhöhe muss grösser als 0 cm sein.';
  if (heightCm > shelfHeight) return `Die Pflanze ist höher als das ${shelfHeight} cm hohe Fach.`;
  const underside = lampUnderside(data, shelf);
  if (Object.values(data.lamps).some((lamp) => lamp.shelf === shelf) && heightCm > underside) return `Die Pflanze reicht über die Lampenunterkante bei ${underside} cm.`;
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
