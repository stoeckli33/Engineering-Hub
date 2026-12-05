import type { ToolEntry } from '../../app/toolRegistryTypes';
import { CabinetPage } from './CabinetPage';

export const plantCabinet = {
  kind: 'tool',
  id: 'plant-cabinet',
  category: 'plant-guide',
  title: 'Meine Vitrine',
  description: 'Pflanzen platzieren und Lichtwerte am Blatt vergleichen.',
  icon: '▤',
  path: '/plant-guide/meine-vitrine',
  status: 'available',
  searchTerms: ['Glasvitrine', 'Pflanzen-Guide', 'Pflanzenlicht', 'Luxmessung', 'Lichtdiagramm', 'Cosmorrow LED'],
  searchContent: ['Monstera deliciosa', 'Alocasia', 'Philodendron', 'Efeutute', 'Beleuchtungsstärke', 'Etage', 'Blattabstand', 'RUDSTA'],
  module: CabinetPage,
} satisfies ToolEntry;
