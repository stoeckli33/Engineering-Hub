import { plantPosition, totalPlantHeight } from './cabinetLighting';
import { placementIssue, plantLight, SHELF_IDS, SHELF_WIDTH_CM, type CabinetData, type Plant, type ShelfId } from './model';
import { getPlantProfile, SHELF_LABELS } from './profiles';

const colours = ['#a677d5', '#558bcc', '#c2943f', '#4c9c74', '#ce799e', '#5ea1a4', '#ba7760', '#8d994c'];
export function plantColour(species: string) {
  const hash = [...species].reduce((value, char) => (Math.imul(value, 31) + char.codePointAt(0)!) >>> 0, 0);
  return colours[hash % colours.length];
}

export const conditionLabels = {
  optimal: 'Optimal', acceptable: 'Akzeptabel', needs: 'Verbesserungsbedarf', critical: 'Kritisch', unknown: 'Unzureichende Daten',
} as const;
export type Condition = keyof typeof conditionLabels;

const footprint = (data: CabinetData) => (data.defaultFootprintCm ?? 12) / SHELF_WIDTH_CM;

function fit(value: number, band: readonly number[]) {
  const lo = band[0]; const hi = band[band.length - 1];
  if (value >= lo && value <= hi) {
    if (band.length !== 3) return 1;
    const target = band[1];
    const span = value > target ? hi - target : target - lo;
    return span > 0 ? 1 - Math.abs(value - target) / span * 0.25 : 1;
  }
  const distance = value < lo ? lo - value : value - hi;
  return Math.max(0, 0.7 - distance / Math.max(hi - lo, Math.abs(hi) * 0.15, 1));
}

export function assessPlacement(data: CabinetData, plant: Plant) {
  const profile = getPlantProfile(plant.species);
  const here = data.shelves[plant.shelf];
  const lighting = plantLight(data, plant);
  const light = profile.lightRequirements;
  const climate = profile.climate;
  const criteria: { name: string; value?: number; band?: readonly number[]; weight: number }[] = [
    { name: 'PPFD', value: lighting.ppfd, band: light?.ppfd, weight: 35 },
    { name: 'DLI', value: lighting.dli, band: light?.dli, weight: 20 },
    { name: 'Beleuchtungsdauer', value: lighting.photoperiodHours, band: light?.hours, weight: 10 },
    { name: 'Temperatur', value: here.temperatureC, band: climate?.temperatureC, weight: 20 },
    { name: 'Luftfeuchtigkeit', value: here.humidityPercent, band: climate?.humidityPercent, weight: 15 },
  ];
  const values = criteria.flatMap(({ value, band, weight, name }) => value !== undefined && Number.isFinite(value) && band ? [{ name, weight, fit: fit(value, band) }] : []);
  const indoorTropicalAirflow = here.airflow === 'low' && here.humidityPercent !== undefined && here.humidityPercent >= 75;
  const weight = values.reduce((sum, criterion) => sum + criterion.weight, 0);
  const score = weight ? Math.round(100 * values.reduce((sum, criterion) => sum + criterion.weight * criterion.fit, 0) / weight - (indoorTropicalAirflow ? 5 : 0)) : undefined;
  const bounded = score === undefined ? undefined : Math.max(0, score);
  const worst = [...values].sort((a, b) => a.fit - b.fit)[0];
  const reason = placementIssue(data, plant.shelf, totalPlantHeight(plant));
  const condition: Condition = reason || (worst?.fit ?? 1) < 0.25 ? 'critical'
    : bounded === undefined ? 'unknown' : bounded < 65 ? 'needs' : bounded < 88 ? 'acceptable' : 'optimal';
  return { condition, score: bounded, known: values.length, lighting,
    reason: reason ?? (worst && worst.fit < 0.75 ? `${worst.name} ausserhalb des Zielbereichs.` : indoorTropicalAirflow ? 'Hohe Feuchte bei geringer Luftzirkulation.'
      : values.length ? 'Bewertet anhand verfügbarer Licht- und Klimawerte.' : 'Für einen Eignungsscore fehlen Vergleichswerte.') };
}

export function placementOptions(data: CabinetData, plant: Plant, onlyShelf?: ShelfId, aim?: number) {
  const width = footprint(data);
  const options = (onlyShelf ? [onlyShelf] : SHELF_IDS).flatMap((shelf) => {
    if (placementIssue(data, shelf, totalPlantHeight(plant))) return [];
    const neighbours = data.plants.filter(({ shelf: here, id }) => here === shelf && id !== plant.id).map((other) => plantPosition(data, other));
    const candidates = [...new Set([aim ?? 0.5, width / 2, 1 - width / 2, ...Array.from({ length: 9 }, (_, index) => (index + 1) / 10),
      ...neighbours.flatMap((centre) => [centre - width, centre + width])])];
    return candidates.filter((x) => x >= width / 2 - 1e-9 && x <= 1 - width / 2 + 1e-9 && neighbours.every((centre) => Math.abs(centre - x) >= width - 1e-9))
      .map((position) => {
        const candidate = { ...plant, shelf, position };
        return { plant: candidate, assessment: assessPlacement(data, candidate) };
      });
  });
  return options.sort((a, b) => aim === undefined
    ? (b.assessment.score ?? 40) - (a.assessment.score ?? 40) || Math.abs(a.plant.position - 0.5) - Math.abs(b.plant.position - 0.5)
    : Math.abs(a.plant.position - aim) - Math.abs(b.plant.position - aim));
}

export function optimizeCabinet(data: CabinetData) {
  const tallestFirst = [...data.plants].sort((a, b) => (totalPlantHeight(b) ?? 0) - (totalPlantHeight(a) ?? 0));
  const available = new Map(data.plants.map((plant) => [plant.id, new Set(placementOptions({ ...data, plants: [] }, plant)
    .filter(({ assessment }) => assessment.condition !== 'critical').map(({ plant }) => plant.shelf)).size]));
  const limitedFirst = [...tallestFirst].sort((a, b) => available.get(a.id)! - available.get(b.id)!);
  const evaluate = (cabinet: CabinetData, plant: Plant) => {
    const { score, condition } = assessPlacement(cabinet, plant);
    return (score ?? 0) - (condition === 'critical' ? 100 : 0);
  };
  const total = (cabinet: CabinetData) => cabinet.plants.reduce((sum, plant) => sum + evaluate(cabinet, plant), 0);

  function distribute(plants: Plant[]) {
    const pool: CabinetData = { ...data, plants: [] };
    for (const plant of plants) {
      const options = placementOptions(pool, plant);
      if (!options.length) return undefined;
      pool.plants.push(options.find(({ assessment }) => assessment.condition !== 'critical')?.plant ?? options[0].plant);
    }
    return pool;
  }

  const alternatives = [distribute(tallestFirst), distribute(limitedFirst)].filter((option): option is CabinetData => option !== undefined);
  const pool = alternatives.sort((a, b) => total(b) - total(a))[0];
  if (!pool || total(pool) < total(data)) return undefined;
  const planned = new Map(pool.plants.map((plant) => [plant.id, plant]));
  const arranged = data.plants.map((plant) => planned.get(plant.id)!);
  const changes = data.plants.map((before, index) => {
    const after = arranged[index];
    const oldPosition = plantPosition(data, before);
    return { before, after, old: assessPlacement(data, before), next: assessPlacement(pool, after),
      moved: before.shelf !== after.shelf || Math.abs(oldPosition - after.position!) > 0.01,
      description: `Vorschlag für ${SHELF_LABELS[after.shelf]} bei ${Math.round(after.position! * 100)} % der Fachbreite.` };
  });
  return { plants: arranged, changes: changes.filter(({ moved }) => moved) };
}
