import { createCabinet, placementCapacity, SHELF_IDS, SPECIES_IDS, STAGES,
  type CabinetData, type Lamp, type LightPoint, type Plant, type Shelf, type ShelfId } from './model';
import { SHELF_LABELS } from './profiles';

const storageKey = 'engineering-hub-plant-cabinet-v1';
const legacyLamps = ['lamp-1', 'lamp-2'] as const;

function invalid(label: string, explanation: string): never {
  throw new Error(`${label}. ${explanation}`);
}

function fields(value: unknown, label: string, allowed: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid(label, 'Ein Objekt wird erwartet.');
  if (Object.keys(value).some((key) => !allowed.includes(key))) return invalid(label, 'Ein Feld ist in dieser Dateiversion unbekannt.');
  return value as Record<string, unknown>;
}

function items(value: unknown, label: string): unknown[] {
  return Array.isArray(value) ? value : invalid(label, 'Eine Liste wird erwartet.');
}

function number(value: unknown, label: string, positive = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (positive && value === 0)) {
    return invalid(label, positive ? 'Eine Zahl grösser als null wird erwartet.' : 'Eine Zahl ab null wird erwartet.');
  }
  return value;
}

function text(value: unknown, label: string): string {
  return typeof value === 'string' ? value : invalid(label, 'Ein Text wird erwartet.');
}

function optionalText(value: unknown, label: string): string | undefined {
  return value === undefined ? undefined : text(value, label);
}

function oneOf<T extends string>(value: unknown, choices: readonly T[], label: string): T {
  return choices.find((choice) => choice === value) ?? invalid(label, 'Die Auswahl ist unbekannt.');
}

function unique<T>(values: readonly T[], label: string) {
  if (new Set(values).size !== values.length) invalid(label, 'Doppelte Einträge sind nicht zulässig.');
}

function decodedKey(key: string, label: string, length: number): unknown[] {
  let decoded: unknown;
  try { decoded = JSON.parse(key); } catch { return invalid(label, 'Die gespeicherte Position ist ungültig.'); }
  if (!Array.isArray(decoded) || decoded.length !== length || JSON.stringify(decoded) !== key) {
    return invalid(label, 'Die gespeicherte Position ist ungültig.');
  }
  return decoded;
}

function checkLayoutKey(key: string, label: string) {
  const [position, height, assignments] = decodedKey(key, label, 3);
  const shelf = oneOf(position, SHELF_IDS, label);
  const heightCm = number(height, label, true);
  let lastLamp = -1;
  const fixtures = items(assignments, label);
  if (fixtures.length === 1 && Array.isArray(fixtures[0]) && fixtures[0][0] === 'roof-led') {
    const entry = fixtures[0];
    const underside = number(entry[1], label, true);
    if (entry.length !== 2 || (shelf === 'top' ? underside > heightCm : underside <= heightCm)) {
      return invalid(label, 'Der Abstand zur oberen LED ist ungültig.');
    }
    return { shelf, heightCm, underside };
  }
  const heights = fixtures.map((assignment) => {
    const pair = items(assignment, label);
    if (pair.length !== 2) return invalid(label, 'Die gespeicherte Lampenzuordnung ist ungültig.');
    const lamp = legacyLamps.indexOf(oneOf(pair[0], legacyLamps, label));
    const underside = number(pair[1], label, true);
    if (lamp <= lastLamp || underside > heightCm) return invalid(label, 'Die gespeicherte Lampenzuordnung ist ungültig.');
    lastLamp = lamp;
    return underside;
  });
  return { shelf, heightCm, underside: heights.length ? Math.min(...heights) : undefined };
}

function checkShelf(value: unknown, shelf: ShelfId): Shelf {
  const label = `Etage ${SHELF_LABELS[shelf]}`;
  const entry = fields(value, label, ['heightCm', 'capacity', 'calibration']);
  const heightCm = number(entry.heightCm, `${label}, Fachhöhe`, true);
  const capacity = number(entry.capacity, `${label}, Stellplätze`);
  if (!Number.isSafeInteger(capacity)) return invalid(label, 'Die Anzahl Stellplätze muss eine ganze Zahl sein.');
  if (entry.calibration === undefined) return { heightCm, capacity };

  const calibrationLabel = `${label}, Messreihe`;
  const calibration = fields(entry.calibration, calibrationLabel, ['layoutKey', 'points']);
  const layoutKey = text(calibration.layoutKey, calibrationLabel);
  const layout = checkLayoutKey(layoutKey, calibrationLabel);
  if (layout.shelf !== shelf || layout.underside === undefined) return invalid(calibrationLabel, 'Die Messreihe benötigt eine Lampe auf dieser Etage.');
  const maxDistance = layout.underside;
  const points = items(calibration.points, calibrationLabel).map((value, index): LightPoint => {
    const pointLabel = `${calibrationLabel}, Messpunkt ${index + 1}`;
    const point = fields(value, pointLabel, ['distanceCm', 'lux']);
    const distanceCm = number(point.distanceCm, `${pointLabel}, Blattabstand`);
    if (distanceCm > maxDistance) return invalid(pointLabel, 'Der Abstand reicht über den Fachboden hinaus.');
    if (distanceCm < Math.max(0, maxDistance - layout.heightCm)) return invalid(pointLabel, 'Der Messpunkt liegt über dieser Etage.');
    return { distanceCm, lux: number(point.lux, `${pointLabel}, Beleuchtungsstärke`) };
  });
  unique(points.map(({ distanceCm }) => distanceCm), `${calibrationLabel}, Abstände`);
  return { heightCm, capacity, calibration: { layoutKey, points } };
}

function checkLamp(value: unknown, label: string, shelves: CabinetData['shelves']): Lamp {
  const lamp = fields(value, label, ['shelf', 'heightCm']);
  const shelf = oneOf(lamp.shelf, SHELF_IDS, `${label}, Etage`);
  const heightCm = number(lamp.heightCm, `${label}, Höhe der Unterkante`, true);
  if (heightCm > shelves[shelf].heightCm) return invalid(label, 'Die Lampenunterkante liegt über dem Fach.');
  return { shelf, heightCm };
}

function checkPlant(value: unknown, index: number): Plant {
  const label = `Pflanze ${index + 1}`;
  const plant = fields(value, label, ['id', 'species', 'stage', 'name', 'heightCm', 'shelf', 'variety', 'watering', 'humidity', 'notes', 'measurements']);
  const id = text(plant.id, `${label}, ID`);
  if (!id.trim()) return invalid(label, 'Die ID fehlt.');
  const measurements = items(plant.measurements, `${label}, Luxmesswerte`).map((value, index) => {
    const measurementLabel = `${label}, Luxmesswert ${index + 1}`;
    const measurement = fields(value, measurementLabel, ['siteKey', 'lux']);
    const siteKey = text(measurement.siteKey, `${measurementLabel}, Standort`);
    const [layoutKey, height] = decodedKey(siteKey, measurementLabel, 2);
    const layout = checkLayoutKey(text(layoutKey, measurementLabel), measurementLabel);
    if (height !== null) {
      const heightCm = number(height, `${measurementLabel}, Pflanzenhöhe`, true);
      if (heightCm > layout.heightCm || (layout.underside !== undefined && heightCm > layout.underside)) {
        return invalid(measurementLabel, 'Die Pflanzenhöhe passt nicht zur aufgezeichneten Position.');
      }
    }
    return { siteKey, lux: number(measurement.lux, `${measurementLabel}, Beleuchtungsstärke`) };
  });
  unique(measurements.map(({ siteKey }) => siteKey), `${label}, Messstandorte`);
  return {
    id, measurements,
    species: oneOf(plant.species, SPECIES_IDS, `${label}, Pflanzenart`),
    stage: oneOf(plant.stage, STAGES, `${label}, Entwicklungsstufe`),
    shelf: oneOf(plant.shelf, SHELF_IDS, `${label}, Etage`),
    name: optionalText(plant.name, `${label}, Name`),
    heightCm: plant.heightCm === undefined ? undefined : number(plant.heightCm, `${label}, Pflanzenhöhe`, true),
    variety: optionalText(plant.variety, `${label}, Sorte`),
    watering: optionalText(plant.watering, `${label}, Bewässerung`),
    humidity: optionalText(plant.humidity, `${label}, Luftfeuchtigkeit`),
    notes: optionalText(plant.notes, `${label}, Notizen`),
  };
}

export function checkCabinet(value: unknown): CabinetData {
  const data = fields(value, 'Vitrinendatei', ['version', 'shelves', 'lamps', 'plants']);
  if (data.version !== 1) return invalid('Vitrinendatei', 'Die Dateiversion wird nicht unterstützt.');

  const shelfData = fields(data.shelves, 'Etagen', SHELF_IDS);
  const shelves = { top: checkShelf(shelfData.top, 'top'), middle: checkShelf(shelfData.middle, 'middle'), bottom: checkShelf(shelfData.bottom, 'bottom') };
  const lampData = fields(data.lamps, 'Lampen', legacyLamps);
  const firstLamp = checkLamp(lampData['lamp-1'], 'Cosmorrow LED', shelves);
  const secondLamp = lampData['lamp-2'] === undefined ? undefined : checkLamp(lampData['lamp-2'], 'Zweite Lampe', shelves);
  if (!secondLamp && firstLamp.shelf !== 'top') return invalid('Cosmorrow LED', 'Die LED gehört zur obersten Etage.');
  const roof = [firstLamp, secondLamp].find((lamp) => lamp?.shelf === 'top');
  const lamps = { 'lamp-1': roof ?? { shelf: 'top' as const, heightCm: shelves.top.heightCm } };
  const plants = items(data.plants, 'Pflanzen').map(checkPlant);
  unique(plants.map(({ id }) => id), 'Pflanzen-ID');

  const checked: CabinetData = { version: 1, shelves, lamps, plants: [] };
  const occupancy: Record<ShelfId, number> = { top: 0, middle: 0, bottom: 0 };
  for (const plant of plants) {
    const label = plant.name?.trim() || `Pflanze auf Etage ${SHELF_LABELS[plant.shelf]}`;
    const { reason } = placementCapacity(checked, plant.shelf, plant.heightCm);
    if (reason) return invalid(label, reason);
    occupancy[plant.shelf] += 1;
    if (occupancy[plant.shelf] > shelves[plant.shelf].capacity) return invalid(`Etage ${SHELF_LABELS[plant.shelf]}`, 'Zu viele Pflanzen für die Zahl der Stellplätze.');
  }
  return { ...checked, plants };
}

export function parseCabinet(text: string): CabinetData {
  let value: unknown;
  try { value = JSON.parse(text); } catch { return invalid('Vitrinendatei', 'Die Datei enthält kein gültiges JSON.'); }
  return checkCabinet(value);
}

export function readCabinet(): CabinetData {
  try {
    const saved = window.localStorage.getItem(storageKey);
    return saved === null ? createCabinet() : parseCabinet(saved);
  } catch {
    return createCabinet();
  }
}

export function saveCabinet(data: CabinetData): void {
  window.localStorage.setItem(storageKey, JSON.stringify(checkCabinet(data)));
}
