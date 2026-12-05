import { describe, expect, it } from 'vitest';
import { createSearchIndex, searchTools } from './toolSearch';
import { toolRegistry } from './toolRegistry';
import type { CategoryEntry } from './toolRegistryTypes';

describe('registry search', () => {
  it('finds nested routes by titles, paths and German spelling variants', () => {
    const index = createSearchIndex(toolRegistry);
    const result = searchTools(index, 'ANLAGENBERECH');
    expect(result[0].entry.title).toBe('Anlagenberechnung');
    expect(result[0].context).toContain('Verfahrenstechnik › Fluidmechanik');
    expect(searchTools(index, 'aehnlichkeitsgesetze')[0].entry.title).toBe('Anlagenberechnung');
    expect(searchTools(index, 'sicher-nicht-registriert')).toEqual([]);
  });

  it('indexes module-provided terms, synonyms and content for a new entry', () => {
    const extension: CategoryEntry = {
      ...toolRegistry,
      children: [...toolRegistry.children, {
        kind: 'tool', id: 'extension', title: 'Prüfbeispiel', description: 'Messdaten', icon: '∑',
        status: 'planned', category: toolRegistry.id, path: '/pruefbeispiel',
        searchTerms: ['Durchfluss'], synonyms: ['Stromsensor'], searchContent: ['Messprotokoll'],
      }],
    };
    const index = createSearchIndex(extension);
    for (const query of ['durchfl', 'stromsensor', 'messprotokoll', 'messdaten', 'pruefbeispiel']) {
      expect(searchTools(index, query).some(({ entry }) => entry.id === 'extension')).toBe(true);
    }
  });

  it('finds the cabinet by name, plant species and lamp', () => {
    const index = createSearchIndex(toolRegistry);
    for (const query of ['meine vitrine', 'monstera', 'cosmorrow']) {
      expect(searchTools(index, query)[0]?.entry.path).toBe('/plant-guide/meine-vitrine');
    }
  });
});
