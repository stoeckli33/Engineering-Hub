import { newId, type LossElement } from './model';
import { isLossElement } from './projectStorage';
import { createFitting, lossCatalog } from './referenceData';

const key = 'engineering-hub.hydraulic-components';

function readComponents(): readonly LossElement[] {
  try {
    const data: unknown = JSON.parse(globalThis.localStorage?.getItem(key) ?? '[]');
    return Array.isArray(data) ? data.filter(isLossElement) : [];
  } catch { return []; }
}

let ownComponents = readComponents();
const listeners = new Set<() => void>();

export function subscribeComponents(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function customComponents() { return ownComponents; }

function save(components: readonly LossElement[]) {
  try {
    if (!globalThis.localStorage) return false;
    globalThis.localStorage.setItem(key, JSON.stringify(components));
    ownComponents = components;
    listeners.forEach((listener) => listener());
    return true;
  } catch { return false; }
}

export function saveCustomComponent(fitting: LossElement, name: string) {
  const entry = { ...fitting, id: newId(), count: 1, enabled: true, name: name.trim() };
  return isLossElement(entry) && Boolean(entry.name) && save([...ownComponents, entry]);
}

export function removeCustomComponent(id: string) {
  return save(ownComponents.filter((item) => item.id !== id));
}

export function componentChoices(own: readonly LossElement[], query: string) {
  const terms = query.toLocaleLowerCase('de-CH').trim().split(/\s+/);
  const matches = (text: string) => terms.every((term) => text.toLocaleLowerCase('de-CH').includes(term));
  return [
    ...lossCatalog.filter(({ label, category }) => matches(`${label} ${category}`))
      .sort((a, b) => Number(b.zeta !== undefined || b.defaults?.value !== undefined) - Number(a.zeta !== undefined || a.defaults?.value !== undefined))
      .map((entry) => ({
      id: entry.id as string, label: entry.label, category: entry.category, symbol: entry.symbol, description: entry.description,
      instantiate: () => createFitting(entry.id),
    })),
    ...own.filter((entry) => matches(`${entry.name} Eigene`)).map((entry) => ({
      id: entry.id, label: entry.name, category: 'Eigene Bibliothek', symbol: entry.kind, description: entry.source,
      instantiate: () => ({ ...entry, id: newId() }),
    })),
  ];
}
