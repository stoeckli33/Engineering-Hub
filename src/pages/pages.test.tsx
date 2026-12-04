import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { RegistryEntry } from '../app/toolRegistryTypes';
import { OverviewPage } from './OverviewPage';
import { moveEntry, orderEntries, readOrder, writeOrder } from './overviewOrder';
import { ToolPage } from './ToolPage';

describe('OverviewPage', () => {
  it.each([2, 4, 10, 50])('renders a card for each of %i entries', (count) => {
    const entries = Array.from({ length: count }, (_, index): RegistryEntry => ({
      kind: 'tool',
      id: `tool-${index}`,
      title: `Tool ${index}`,
      description: 'Beschreibung',
      icon: '∑',
      path: `/tools/tool-${index}`,
      status: 'planned',
      category: 'tools',
    }));

    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <OverviewPage overviewId="test" title="Übersicht" entries={entries} />
      </MemoryRouter>,
    );

    expect(markup.match(/<li(?:\s|>)/g)).toHaveLength(count);
    for (const entry of entries) {
      expect(markup).toContain(`href="${entry.path}"`);
    }
  });

  it('renders the configured empty state for a category without entries', () => {
    const markup = renderToStaticMarkup(
      <OverviewPage overviewId="empty" title="Übersicht" entries={[]} emptyMessage="Diese Kategorie ist leer." />,
    );

    expect(markup).toContain('Diese Kategorie ist leer.');
    expect(markup).not.toContain('<li>');
  });
});

describe('Overview card order', () => {
  it('keeps valid saved entries and appends newly registered entries in registry order', () => {
    const entries = ['a', 'b', 'new-one', 'new-two'].map((id) => ({ id }));
    expect(orderEntries(entries, ['missing', 'b', 'b', 'a']).map(({ id }) => id))
      .toEqual(['b', 'a', 'new-one', 'new-two']);
    expect(moveEntry(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a']);
  });

  it('keeps orders isolated by overview and restores defaults independently', () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    } });
    try {
      writeOrder('dashboard', ['b', 'a']);
      writeOrder('subfolder', ['d', 'c']);
      expect(readOrder('dashboard')).toEqual(['b', 'a']);
      writeOrder('dashboard', []);
      expect(readOrder('dashboard')).toEqual([]);
      expect(readOrder('subfolder')).toEqual(['d', 'c']);
      storage.set([...storage.keys()][0], '{broken');
      expect(readOrder('subfolder')).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('ToolPage', () => {
  it('shows supplied slots and custom content and omits empty slots', () => {
    const markup = renderToStaticMarkup(
      <ToolPage
        title="Beispiel"
        slots={{ inputs: <input aria-label="Beispielwert" />, results: 0, formulas: null, warnings: false }}
      >
        <p>Individueller Inhalt</p>
      </ToolPage>,
    );

    expect(markup).toContain('Eingabeparameter');
    expect(markup).toContain('Beispielwert');
    expect(markup).toContain('Ergebnisse');
    expect(markup).toContain('>0<');
    expect(markup).toContain('Individueller Inhalt');
    expect(markup).not.toContain('Formeln und Berechnungswege');
    expect(markup).not.toContain('Warnungen und Plausibilitätsprüfungen');
    expect(markup).not.toContain('Quellen');
  });
});
