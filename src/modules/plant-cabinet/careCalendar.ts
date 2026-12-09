import type { Plant } from './model';
import { getPlantProfile } from './profiles';

const rules = {
  reservoir: { label: 'Wasserreservoir kontrollieren', description: 'Wasserstand, Docht und Substratfeuchte prüfen.', interval: 5, priority: 'high', scope: 'plant' },
  moisture: { label: 'Substratfeuchtigkeit kontrollieren', description: 'Erst bei passendem Austrocknungsgrad giessen.', interval: 7, priority: 'high', scope: 'plant' },
  feed: { label: 'Düngebedarf prüfen', description: 'Wachstum, vorhandene Nährstoffe und Produktangaben berücksichtigen.', interval: 28, priority: 'normal', scope: 'plant' },
  repot: { label: 'Umtopfbedarf prüfen', description: 'Topfgrösse, Wurzeln und Substratstruktur beurteilen.', interval: 120, priority: 'low', scope: 'plant' },
  roots: { label: 'Wurzeln kontrollieren', description: 'Sichtbare Wurzeln und Abzugslöcher kontrollieren.', interval: 42, priority: 'normal', scope: 'plant' },
  pests: { label: 'Schädlinge kontrollieren', description: 'Blattunterseiten, Blattachseln und neue Triebe prüfen.', interval: 7, priority: 'high', scope: 'plant' },
  leaves: { label: 'Blätter reinigen', description: 'Bei sichtbarem Staub das Laub schonend reinigen.', interval: 21, priority: 'low', scope: 'plant' },
  growth: { label: 'Pflanzenhöhe kontrollieren', description: 'Bei deutlichem Wachstum die Gesamthöhe in der Vitrine aktualisieren.', interval: 21, priority: 'normal', scope: 'plant' },
  lamp: { label: 'Lampe und Lampenabstand prüfen', description: 'Abstand und Lichtangebot an der Blattoberkante prüfen.', interval: 21, priority: 'normal', scope: 'plant' },
  clean: { label: 'Vitrine reinigen', description: 'Böden, Ablagen und Kondenswasser kontrollieren.', interval: 30, priority: 'low', scope: 'cabinet' },
  airflow: { label: 'Luftzirkulation prüfen', description: 'Luftwege, Lüfter und dichte Blattgruppen kontrollieren.', interval: 14, priority: 'normal', scope: 'cabinet' },
} as const;

export type CareKind = keyof typeof rules;
export type CarePriority = typeof rules[CareKind]['priority'];
export type CarePlan = { interval?: number; dueOn?: string; enabled?: boolean };
export interface CareCompletion { id: string; taskId: string; plantId?: string; plantName?: string; kind: CareKind; dueOn: string; completedOn: string }
export interface CareData { version: 1; startedOn: string; starts?: Record<string, string>; plans: Record<string, CarePlan>; history: CareCompletion[] }
export interface CareTask { id: string; plantId?: string; plantName?: string; kind: CareKind; label: string; description: string;
  dueOn: string; priority: CarePriority; interval: number }

export const careTaskLabel = (kind: CareKind) => rules[kind].label;

export function calendarToday(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((value) => String(value).padStart(2, '0')).join('-');
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01') return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function addDays(day: string, amount: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.getUTCFullYear() > 9999 ? '9999-12-31' : date.toISOString().slice(0, 10);
}

export function createCare(day = calendarToday()): CareData {
  return { version: 1, startedOn: day, starts: {}, plans: {}, history: [] };
}

type UnknownFields = Record<string, unknown>;
const fields = (value: unknown): value is UnknownFields => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const validId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 1000;
const validInterval = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 3650;
function invalidCare(): never { throw new Error('Der Pflegekalender enthält ungültige Daten oder eine unbekannte Version.'); }
const taskId = (kind: CareKind, plantId?: string) => plantId === undefined ? `cabinet:${kind}` : `plant:${kind}:${plantId}`;

export function parseCare(value: unknown): CareData {
  if (!fields(value) || value.version !== 1 || !isDate(value.startedOn) || !fields(value.plans) || !Array.isArray(value.history)
    || (value.starts !== undefined && !fields(value.starts))) return invalidCare();
  const plans = Object.fromEntries(Object.entries(value.plans).map(([id, raw]) => {
    if (!validId(id) || !fields(raw) || (raw.interval !== undefined && !validInterval(raw.interval)) || (raw.dueOn !== undefined && !isDate(raw.dueOn))
      || (raw.enabled !== undefined && typeof raw.enabled !== 'boolean')) return invalidCare();
    return [id, { ...(raw.interval === undefined ? {} : { interval: raw.interval }), ...(raw.dueOn === undefined ? {} : { dueOn: raw.dueOn }),
      ...(raw.enabled === undefined ? {} : { enabled: raw.enabled }) }];
  }));
  const starts = Object.fromEntries(Object.entries(value.starts ?? {}).map(([id, first]) => {
    if (!validId(id) || !isDate(first)) return invalidCare();
    return [id, first];
  }));
  const ids = new Set<string>();
  const history = value.history.map((row): CareCompletion => {
    if (!fields(row) || !validId(row.id) || ids.has(row.id) || !validId(row.taskId)
      || typeof row.kind !== 'string' || !Object.hasOwn(rules, row.kind)
      || (row.plantId !== undefined && !validId(row.plantId)) || (row.plantName !== undefined && typeof row.plantName !== 'string')
      || !isDate(row.dueOn) || !isDate(row.completedOn)) return invalidCare();
    const kind = row.kind as CareKind;
    if ((rules[kind].scope === 'plant') !== Boolean(row.plantId) || row.taskId !== taskId(kind, row.plantId)) return invalidCare();
    ids.add(row.id);
    return { id: row.id, taskId: row.taskId, kind, dueOn: row.dueOn, completedOn: row.completedOn,
      ...(row.plantId === undefined ? {} : { plantId: row.plantId }), ...(row.plantName === undefined ? {} : { plantName: row.plantName }) };
  });
  return { version: 1, startedOn: value.startedOn, starts, plans, history };
}

export function planNewPlants(data: CareData, plants: readonly Plant[], today = calendarToday()): CareData {
  const starts = data.starts ?? {};
  const newEntries = plants.filter(({ id }) => !Object.hasOwn(starts, id));
  return newEntries.length ? { ...data, starts: { ...starts, ...Object.fromEntries(newEntries.map(({ id }) => [id, today])) } } : data;
}

export function careTasks(data: CareData, plants: readonly Plant[], today = calendarToday()): CareTask[] {
  const completions = new Map<string, string>();
  for (const entry of data.history) {
    if ((completions.get(entry.taskId) ?? '') < entry.completedOn) completions.set(entry.taskId, entry.completedOn);
  }

  function suggest(kind: CareKind, plant?: Plant): CareTask[] {
    const rule = rules[kind];
    const plantId = plant?.id;
    const id = taskId(kind, plantId);
    const plan = data.plans[id];
    if (plan?.enabled === false || (kind === 'reservoir' && !plan?.enabled)) return [];
    const profile = plant ? getPlantProfile(plant.species) : undefined;
    const moisture = profile?.care?.moisture;
    const defaultInterval = kind === 'moisture' ? moisture === 'even' ? 3 : moisture === 'dry' ? 10 : rule.interval : rule.interval;
    const interval = plan?.interval ?? defaultInterval;
    const start = plantId === undefined ? data.startedOn : data.starts && Object.hasOwn(data.starts, plantId) ? data.starts[plantId] : today;
    const dueOn = plan?.dueOn ?? addDays(completions.get(id) ?? start, interval);
    const description = kind === 'moisture' ? profile?.watering ?? rule.description : rule.description;
    return [{ id, plantId, plantName: plant?.name?.trim() || profile?.name, kind, label: rule.label, description, dueOn, priority: rule.priority, interval }];
  }

  return (Object.keys(rules) as CareKind[]).flatMap((kind) => rules[kind].scope === 'cabinet' ? suggest(kind) : plants.flatMap((plant) => suggest(kind, plant)))
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || (a.priority === b.priority ? 0 : priorities[a.priority] - priorities[b.priority]) || a.label.localeCompare(b.label));
}

const priorities = { high: 0, normal: 1, low: 2 };

export function groupCareTasks(tasks: readonly CareTask[], day = calendarToday()) {
  const week = addDays(day, 7);
  return {
    overdue: tasks.filter(({ dueOn }) => dueOn < day), today: tasks.filter(({ dueOn }) => dueOn === day),
    upcoming: tasks.filter(({ dueOn }) => dueOn > day && dueOn <= week), later: tasks.filter(({ dueOn }) => dueOn > week),
  };
}

export function updateCarePlan(data: CareData, id: string, update: CarePlan): CareData {
  return parseCare({ ...data, plans: { ...data.plans, [id]: { ...data.plans[id], ...update } } });
}

export function setReservoir(data: CareData, plantId: string, enabled: boolean, day = calendarToday()): CareData {
  const id = taskId('reservoir', plantId);
  const dueOn = enabled ? addDays(day, data.plans[id]?.interval ?? rules.reservoir.interval) : undefined;
  return updateCarePlan(data, id, { enabled, dueOn });
}

export function completeCare(data: CareData, task: CareTask, day = calendarToday(), id: string = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`): CareData {
  if (data.history.some(({ taskId, dueOn }) => taskId === task.id && dueOn === task.dueOn)) return data;
  const cleared = updateCarePlan(data, task.id, { dueOn: undefined });
  const entry = { id, taskId: task.id, plantId: task.plantId, plantName: task.plantName, kind: task.kind, dueOn: task.dueOn, completedOn: day };
  return parseCare({ ...cleared, history: [...cleared.history, entry] });
}

export function mergeCare(current: CareData, incoming: CareData): CareData {
  const history = new Map(incoming.history.map((entry) => [entry.id, entry]));
  current.history.forEach((entry) => history.set(entry.id, entry));
  const starts = { ...incoming.starts };
  for (const [id, start] of Object.entries(current.starts ?? {})) if (!Object.hasOwn(starts, id) || start < starts[id]) {
    Object.defineProperty(starts, id, { value: start, enumerable: true, configurable: true, writable: true });
  }
  return parseCare({ version: 1, startedOn: current.startedOn < incoming.startedOn ? current.startedOn : incoming.startedOn,
    plans: { ...incoming.plans, ...current.plans }, starts, history: [...history.values()] });
}

const store = 'calendar';
const key = 'personal';

function openCalendar(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('Der Browser kann den lokalen Pflegekalender nicht öffnen.')); return; }
    const request = indexedDB.open('engineering-hub-plant-care', 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store); };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Der Pflegekalender ist in einem anderen Fenster geöffnet.'));
    request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
  });
}

export async function updateStoredCare(change: (current: CareData) => CareData = (current) => current): Promise<CareData> {
  const db = await openCalendar();
  try {
    return await new Promise<CareData>((resolve, reject) => {
      const transaction = db.transaction(store, 'readwrite');
      const saved = transaction.objectStore(store).get(key);
      let data: CareData;
      transaction.oncomplete = () => resolve(data);
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error('Der Pflegekalender konnte nicht geladen werden.'));
      saved.onsuccess = () => {
        try {
          const current = saved.result === undefined ? createCare() : parseCare(saved.result);
          const next = change(current);
          data = next === current ? current : parseCare(next);
          if (saved.result === undefined || next !== current) transaction.objectStore(store).put(data, key);
        } catch (error) { reject(error); transaction.abort(); }
      };
    });
  } finally { db.close(); }
}

export const loadCare = () => updateStoredCare();

export async function saveCare(data: CareData): Promise<void> {
  const checked = parseCare(data);
  const db = await openCalendar();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(store, 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error('Der Pflegekalender konnte nicht gespeichert werden.'));
      transaction.objectStore(store).put(checked, key);
    });
  } finally { db.close(); }
}
