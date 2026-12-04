const prefix = 'engineering-hub:overview-order:';

export function orderEntries<T extends { id: string }>(entries: readonly T[], order: readonly string[]): T[] {
  const remaining = new Map(entries.map((entry) => [entry.id, entry]));
  const sorted: T[] = [];
  for (const id of order) {
    const entry = remaining.get(id);
    if (entry) {
      sorted.push(entry);
      remaining.delete(id);
    }
  }
  return sorted.concat([...remaining.values()]);
}

export function moveEntry(order: readonly string[], id: string, index: number): string[] {
  const next = [...order];
  const current = next.indexOf(id);
  if (current < 0) return next;
  next.splice(current, 1);
  next.splice(index, 0, id);
  return next;
}

export function readOrder(overviewId: string): string[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(prefix + overviewId) ?? '[]');
    return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function writeOrder(overviewId: string, order: readonly string[]): void {
  try {
    if (order.length) window.localStorage.setItem(prefix + overviewId, JSON.stringify(order));
    else window.localStorage.removeItem(prefix + overviewId);
  } catch {
    // The order remains usable for this visit when browser storage is unavailable.
  }
}
