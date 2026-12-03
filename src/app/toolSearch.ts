import type { CategoryEntry, RegistryEntry } from './toolRegistryTypes';

interface SearchEntry {
  entry: RegistryEntry;
  context: string;
  title: string;
  text: string;
}

function normalize(text: string) {
  return text.toLowerCase()
    .replace(/ä|ae/g, 'a').replace(/ö|oe/g, 'o').replace(/ü|ue/g, 'u').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function createSearchIndex(root: CategoryEntry) {
  function visit(entry: RegistryEntry, ancestors: readonly string[]): SearchEntry[] {
    const context = ancestors.join(' › ');
    const { title, description, path, searchTerms = [], synonyms = [], searchContent = [] } = entry;
    const item = { entry, context, title: normalize(title), text: normalize([title, description, context, path, ...searchTerms, ...synonyms, ...searchContent].join(' ')) };
    return entry.kind === 'category' ? [item, ...entry.children.flatMap((child) => visit(child, [...ancestors, title]))] : [item];
  }

  return visit(root, []);
}

export function searchTools(index: readonly SearchEntry[], query: string) {
  const phrase = normalize(query);
  if (!phrase) return [];

  const words = phrase.split(' ');
  return index.filter(({ text }) => words.every((word) => text.includes(word)))
    .map((item) => ({ item, rank: item.title === phrase ? 0 : item.title.startsWith(phrase) ? 1 : words.every((word) => item.title.includes(word)) ? 2 : 3 }))
    .sort((left, right) => left.rank - right.rank).map(({ item }) => item);
}
