import type { CategoryEntry, ToolEntry } from '../../app/toolRegistryTypes';
import { DishedHeadPage } from './DishedHeadPage';

const pressureVesselsPath = '/maschinenbau/druckbehaelter';

export const dishedHead: ToolEntry = {
  kind: 'tool',
  id: 'dished-head',
  category: 'pressure-vessels',
  title: 'Klöpperboden (DIN 28011)',
  description: 'Radien und Höhen aus Aussendurchmesser und Wandstärke berechnen.',
  icon: '⌒',
  path: `${pressureVesselsPath}/kloepperboden`,
  status: 'available',
  module: DishedHeadPage,
  searchTerms: ['Behälterboden', 'Bordhöhe', 'Krempenradius', 'Wölbungsradius'],
};

export const pressureVessels: CategoryEntry = {
  kind: 'category',
  id: 'pressure-vessels',
  category: 'mechanical',
  title: 'Druckbehälter',
  description: 'Geometrische Berechnungen für Behälterböden.',
  icon: '⌒',
  path: pressureVesselsPath,
  defaultChildId: dishedHead.id,
  children: [dishedHead],
};
