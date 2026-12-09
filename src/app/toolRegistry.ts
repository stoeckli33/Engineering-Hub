import { PumpSizingPage } from '../modules/pump-sizing/PumpSizingPage';
import { pumpEngineering } from '../modules/pump-engineering/registry';
import { plantGuideTools } from '../modules/plant-cabinet/registry';
import { pressureVessels } from '../modules/pressure-vessels/registry';
import type { CategoryEntry, RegistryEntry } from './toolRegistryTypes';

export const toolRegistry: CategoryEntry = {
  kind: 'category',
  id: 'dashboard',
  title: 'Engineering-Hub',
  description: 'Technische Anwendungen und Datenanalysen im Browser.',
  icon: '∿',
  path: '/',
  children: [
  {
    kind: 'category', id: 'tech', title: 'Technik', category: 'dashboard', path: '/technik', icon: '⚙︎',
    description: 'Berechnungen, technische Grundlagen und Datenanalyse.',
    children: [
    {
      kind: 'category',
      id: 'pumps',
      category: 'tech',
      title: 'Verfahrenstechnik',
      description: 'Fluidmechanik · Pumpenauswahl',
      icon: '≈',
      path: '/pumpentechnik',
      synonyms: ['Pumpentechnik', 'Transporttechnik'],
      defaultChildId: pumpEngineering.id,
      children: [
        pumpEngineering,
        {
          kind: 'category',
          id: 'pump-selection',
          category: 'pumps',
          title: 'Pumpenauswahl',
          description: 'Anwendungen für die Auslegung und den Vergleich von Pumpen.',
          icon: '≈',
          path: '/pumpentechnik/pumpenauswahl',
          children: [
            {
              kind: 'tool',
              id: 'pump-sizing',
              category: 'pump-selection',
              title: 'Pumpenauslegung',
              description: 'Pumpen für einen vorgegebenen Betriebspunkt auslegen.',
              icon: '≈',
              path: '/pumpentechnik/pumpenauswahl/pumpenauslegung',
              status: 'planned',
              module: PumpSizingPage,
            },
            {
              kind: 'tool',
              id: 'pump-curves',
              category: 'pump-selection',
              title: 'Pumpenkennlinien',
              description: 'Kennlinien verschiedener Pumpen vergleichen.',
              icon: '⌁',
              path: '/pumpentechnik/pumpenauswahl/pumpenkennlinien',
              status: 'planned',
            },
          ],
        },
      ],
    },
    {
      kind: 'category',
      id: 'mechanical',
      category: 'tech',
      title: 'Maschinenbau',
      description: 'Technische Berechnungen für den Maschinenbau.',
      icon: '⚙\uFE0E',
      path: '/maschinenbau',
      children: [pressureVessels],
    },
    {
      kind: 'category',
      id: 'file-analysis',
      category: 'tech',
      title: 'Datenanalyse',
      synonyms: ['Dateianalyse'],
      description: 'Inhalte lokal ausgewählter Dateien untersuchen.',
      icon: '▤',
      path: '/dateianalyse',
      children: [
        {
          kind: 'tool',
          id: 'pdf-analysis',
          category: 'file-analysis',
          title: 'PDF-Analyse',
          description: 'Informationen aus PDF-Dokumenten auswerten.',
          icon: '▤',
          path: '/dateianalyse/pdf',
          status: 'planned',
        },
        {
          kind: 'tool',
          id: 'excel-analysis',
          category: 'file-analysis',
          title: 'Excel-Analyse',
          description: 'Tabellendaten aus Excel-Dateien auswerten.',
          icon: '▦',
          path: '/dateianalyse/excel',
          status: 'planned',
        },
      ],
    },
    {
      kind: 'category',
      id: 'visualization',
      category: 'tech',
      title: 'Datenvisualisierung',
      description: 'Mess- und Berechnungsdaten in Diagrammen vergleichen.',
      icon: '▥',
      path: '/datenvisualisierung',
      status: 'planned',
      children: [],
    },
  ],
  },
  {
    kind: 'category', id: 'home', title: 'Home', category: 'dashboard', path: '/home', icon: '⌂',
    description: 'Persönliche Anwendungen.',
    children: [{
      kind: 'category', id: 'plant-guide', category: 'home', title: 'Pflanzen-Guide', icon: '♧', path: '/plant-guide',
      description: 'Pflanzenvitrine, Pflanzenwissen und Pflege.', synonyms: ['Plant Guide'],
      children: [...plantGuideTools, {
        kind: 'tool', id: 'plant-lighting', category: 'plant-guide', title: 'Pflanzenbeleuchtung',
        description: 'Die Beleuchtung einer Pflanzenvitrine dimensionieren.', icon: '☼', path: '/plant-guide/pflanzenbeleuchtung', status: 'planned',
      }],
    }],
  },
  ],
};

export function visibleRegistry(homeUnlocked: boolean): CategoryEntry {
  if (homeUnlocked) return toolRegistry;
  return { ...toolRegistry, children: toolRegistry.children.map((entry) => entry.kind === 'category' && entry.id === 'home'
    ? { ...entry, children: [], icon: '🔒︎', description: 'Persönliche Anwendungen mit PIN öffnen.' } : entry) };
}

interface RegistryRoute {
  entry: RegistryEntry;
  ancestors: readonly CategoryEntry[];
}

function collectRoutes(entry: RegistryEntry, ancestors: readonly CategoryEntry[] = []): RegistryRoute[] {
  const route = { entry, ancestors };
  if (entry.kind === 'tool') return [route];

  return [route, ...entry.children.flatMap((child) => collectRoutes(child, [...ancestors, entry]))];
}

export const registryRoutes = collectRoutes(toolRegistry);
