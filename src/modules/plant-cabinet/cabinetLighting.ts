import { COSMORROW, estimateLampLux, LUX_PER_PPFD } from './lampLightEstimate';
import type { CabinetData, Lamp, Plant, ShelfId } from './model';

const levels: readonly ShelfId[] = ['top', 'middle', 'bottom'];
const defaultHours = 12;

export function totalPlantHeight(plant: Pick<Plant, 'heightCm' | 'potHeightCm'>) {
  return plant.heightCm === undefined ? undefined : plant.heightCm + (plant.potHeightCm ?? 0);
}

export function plantPosition(data: CabinetData, plant: Plant) {
  const occupants = data.plants.filter(({ shelf }) => shelf === plant.shelf);
  const index = occupants.findIndex(({ id }) => id === plant.id);
  return plant.position ?? (index < 0 ? 0.5 : (index + 0.5) / occupants.length);
}

export function hasPotentialShade(data: CabinetData, plant: Plant) {
  const height = totalPlantHeight(plant);
  if (height === undefined) return false;
  const position = plantPosition(data, plant);
  return data.plants.some((other) => other.shelf === plant.shelf && other.id !== plant.id && (totalPlantHeight(other) ?? 0) - height >= 12
    && Math.abs(plantPosition(data, other) - position) < (data.defaultFootprintCm ?? 12) * 1.5 / 60);
}

export function dailyLightIntegral(intervals: readonly { ppfd: number; hours: number }[]) {
  if (!intervals.every(({ ppfd, hours }) => Number.isFinite(ppfd) && ppfd >= 0 && Number.isFinite(hours) && hours >= 0 && hours <= 24)) return undefined;
  const sum = intervals.reduce((total, { ppfd, hours }) => total + ppfd * hours * 0.0036, 0);
  return Number.isFinite(sum) ? sum : undefined;
}

export function fixtureDistance(data: CabinetData, lamp: Lamp, shelf: ShelfId, height = 0) {
  const target = levels.indexOf(shelf);
  const origin = levels.indexOf(lamp.shelf);
  if (origin > target) return undefined;
  return levels.slice(origin + 1, target + 1).reduce((height, level) => height + data.shelves[level].heightCm, lamp.heightCm) - height;
}

function interpolate(points: NonNullable<Lamp['ppfdPoints']>, distanceCm: number) {
  const sorted = [...points].sort((a, b) => a.distanceCm - b.distanceCm);
  const upper = sorted.findIndex((point) => point.distanceCm >= distanceCm);
  if (upper < 0) return undefined;
  const next = sorted[upper];
  if (next.distanceCm === distanceCm) return next.ppfd;
  if (upper === 0) return undefined;
  const previous = sorted[upper - 1];
  return previous.ppfd + (next.ppfd - previous.ppfd) * (distanceCm - previous.distanceCm) / (next.distanceCm - previous.distanceCm);
}

export function fixtureLighting(data: CabinetData, shelf: ShelfId, height: number, position?: number) {
  return Object.values(data.lamps).flatMap((lamp) => {
    const vertical = fixtureDistance(data, lamp, shelf, height);
    if (vertical === undefined || vertical < 0 || !Number.isFinite(vertical)) return [];
    const offset = position === undefined ? 0 : ((lamp.position ?? 0.5) - position) * 60;
    const distanceCm = Math.hypot(vertical, offset);
    const measured = interpolate(lamp.ppfdPoints ?? [], distanceCm);
    const glassCrossings = levels.indexOf(shelf) - levels.indexOf(lamp.shelf);
    const model = estimateLampLux(Math.max(COSMORROW.reference.distanceCm, distanceCm)) / LUX_PER_PPFD;
    const glassEstimate = 0.88 ** glassCrossings;
    const transmission = glassCrossings === 0 ? 1 : glassEstimate;
    return [{ distanceCm, hours: lamp.hours ?? defaultHours, ppfd: (measured ?? model) * transmission, measured: measured !== undefined && glassCrossings === 0 }];
  });
}
