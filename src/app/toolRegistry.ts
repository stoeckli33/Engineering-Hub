import { PumpSizingPage } from '../modules/pump-sizing/PumpSizingPage';
import { pumpEngineering } from '../modules/pump-engineering/registry';
import { plantCabinet } from '../modules/plant-cabinet/registry';
import { pressureVessels } from '../modules/pressure-vessels/registry';
import type { CategoryEntry, RegistryEntry } from './toolRegistryTypes';

export const toolRegistry: CategoryEntry = {
  kind: 'category',
  id: 'dashboard',
  title: 'Engineering-Hub',
  description: 'Technische Anwendungen und Datenanalysen im Browser.',
  icon: '∿',
  path: '/',
  overviewGroups: [
    { id: 'dashboard', title: 'Technik', entryIds: ['pumps', 'mechanical', 'file-analysis', 'visualization'] },
    { id: 'dashboard-home', title: 'Home', entryIds: ['plant-guide'] },
  ],
  children: [
    {
      kind: 'category',
      id: 'pumps',
      category: 'dashboard',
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
      id: 'plant-guide',
      category: 'dashboard',
      title: 'Pflanzen-Guide',
      description: 'Pflanzenvitrinen einrichten und die Beleuchtung planen.',
      icon: '♧',
      path: '/plant-guide',
      synonyms: ['Plant Guide'],
      defaultChildId: plantCabinet.id,
      children: [
        plantCabinet,
        {
          kind: 'tool',
          id: 'plant-lighting',
          category: 'plant-guide',
          title: 'Pflanzenbeleuchtung',
          description: 'Die Beleuchtung einer Pflanzenvitrine dimensionieren.',
          icon: '☼',
          path: '/plant-guide/pflanzenbeleuchtung',
          status: 'planned',
        },
      ],
    },
    {
      kind: 'category',
      id: 'mechanical',
      category: 'dashboard',
      title: 'Maschinenbau',
      description: 'Technische Berechnungen für den Maschinenbau.',
      icon: '⚙\uFE0E',
      path: '/maschinenbau',
      children: [pressureVessels],
    },
    {
      kind: 'category',
      id: 'file-analysis',
      category: 'dashboard',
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
      category: 'dashboard',
      title: 'Datenvisualisierung',
      description: 'Mess- und Berechnungsdaten in Diagrammen vergleichen.',
      icon: '▥',
      path: '/datenvisualisierung',
      status: 'planned',
      children: [],
    },
  ],
};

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
