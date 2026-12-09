import type { ToolEntry } from '../../app/toolRegistryTypes';
import { CabinetPage } from './CabinetPage';
import { PlantDatabasePage } from './PlantDatabasePage';
import { PlantHealthPage } from './PlantHealthPage';
import { SubstratePage } from './SubstratePage';
import { CareCalendarPage } from './CareCalendarPage';
import { ExportImportPage } from './ExportImportPage';

export const plantCabinet = {
  kind: 'tool',
  id: 'plant-cabinet',
  category: 'plant-guide',
  title: 'Meine Pflanzenvitrine',
  description: 'Pflanzen platzieren und Lichtwerte am Blatt vergleichen.',
  icon: '▤',
  path: '/plant-guide/meine-vitrine',
  status: 'available',
  searchTerms: ['Meine Vitrine', 'Glasvitrine', 'Pflanzen-Guide', 'Pflanzenlicht', 'Luxmessung', 'Lichtdiagramm', 'Cosmorrow LED', 'PPFD', 'DLI'],
  searchContent: ['Monstera deliciosa', 'Alocasia', 'Philodendron', 'Efeutute', 'Beleuchtungsstärke', 'Etage', 'Blattabstand', 'RUDSTA'],
  module: CabinetPage,
} satisfies ToolEntry;

export const plantGuideTools = [
  plantCabinet,
  { kind: 'tool', id: 'plant-database', category: 'plant-guide', path: '/plant-guide/pflanzendatenbank', status: 'available', module: PlantDatabasePage,
    title: 'Pflanzendatenbank', description: 'Arten und Züchtungen suchen, Eigenschaften und Quellen nachlesen.', icon: '♧', searchTerms: ['Botanik', 'Sorten', 'Panaschierung'] },
  { kind: 'tool', id: 'plant-health', category: 'plant-guide', path: '/plant-guide/gesundheits-check', status: 'available', module: PlantHealthPage,
    title: 'Pflanzengesundheits-Check', description: 'Symptome, mögliche Ursachen und nächste Kontrollen.', icon: '✚', searchTerms: ['Gelbe Blätter', 'Schädlinge', 'Wurzelfäule'] },
  { kind: 'tool', id: 'plant-substrate', category: 'plant-guide', path: '/plant-guide/substrat-rechner', status: 'available', module: SubstratePage,
    title: 'Substrat-Rechner', description: 'Topfvolumen und passende Substratmischung berechnen.', icon: '◒', searchTerms: ['Pflanzenerde', 'Selbstbewässerung', 'Semi-Hydro'] },
  { kind: 'tool', id: 'plant-care', category: 'plant-guide', path: '/plant-guide/pflegekalender', status: 'available', module: CareCalendarPage,
    title: 'Pflegekalender', description: 'Kontrollen planen und erledigte Pflegeaufgaben nachverfolgen.', icon: '▦', searchTerms: ['Bewässerung', 'Umtopfen', 'Erinnerung'] },
  { kind: 'tool', id: 'plant-export', category: 'plant-guide', path: '/plant-guide/export-import', status: 'available', module: ExportImportPage,
    title: 'Export und Import', description: 'Berichte erstellen und Vitrinen- und Pflegedaten sichern.', icon: '⇅', searchTerms: ['Datensicherung', 'XLSX', 'PDF', 'JSON'] },
] satisfies readonly ToolEntry[];
