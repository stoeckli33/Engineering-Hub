import { newId, type Fluid, type LossElement, type LossKind } from './model';

export const sources = {
  bernoulli: 'https://www.energy.gov/sites/default/files/2026-04/DOE-HDBK-1012-92_VOL3.pdf#page=47',
  energyBalance: 'https://www.usbr.gov/tsc/techreferences/designstandards-datacollectionguides/finalds-pdfs/DS14-4wMIR.pdf#page=81',
  losses: 'https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P10113EM.TXT',
  colebrook: 'https://doi.org/10.1680/ijoti.1939.13150',
  water: 'https://webbook.nist.gov/chemistry/fluid/',
};

export const waterAt20C: Fluid = {
  name: 'Wasser (20 °C)', temperature: 293.15, density: 998.2, viscosityKind: 'dynamic', viscosity: 0.001002,
  vaporPressure: 2339, atmosphericPressure: 101325, heatCapacity: 4182,
};

export const mediaLibrary = [waterAt20C] as const;

interface CatalogEntry {
  id: LossKind;
  label: string;
  zeta?: number;
  source?: string;
}

const documentedDefaults = 'TU Graz, Auslegung von Pumpen und Anlagen, S. 70';

export const lossCatalog: readonly CatalogEntry[] = [
  { id: 'straight', label: 'Gerade Rohrleitung (zusätzlicher lokaler Widerstand)' },
  { id: 'entrance', label: 'Scharfkantiger Rohreintritt', zeta: 0.5, source: documentedDefaults },
  { id: 'exit', label: 'Austritt in grossen Behälter', zeta: 1, source: documentedDefaults },
  { id: 'elbow-90', label: 'Rohrbogen 90°' },
  { id: 'elbow-45', label: 'Rohrbogen 45°' },
  { id: 'tee-run', label: 'T-Stück Durchgang' },
  { id: 'tee-branch', label: 'T-Stück Abzweigung' },
  { id: 'gate', label: 'Schieber' },
  { id: 'stop-valve', label: 'Absperrventil' },
  { id: 'ball-valve', label: 'Kugelhahn' },
  { id: 'check-valve', label: 'Rückschlagventil' },
  { id: 'expansion', label: 'Querschnittserweiterung' },
  { id: 'contraction', label: 'Querschnittsverengung' },
  { id: 'diffuser', label: 'Diffusor' },
  { id: 'venturi', label: 'Venturirohr' },
  { id: 'custom', label: 'Benutzerdefinierter Widerstand' },
];

export function createFitting(kind: LossKind = 'custom'): LossElement {
  const entry = lossCatalog.find((item) => item.id === kind);
  return {
    id: newId(), kind, name: entry?.label ?? 'Benutzerdefinierter Widerstand', enabled: true, count: 1,
    method: kind === 'diffuser' ? 'diffuser' : 'zeta', value: entry?.zeta, reference: 'pipe', source: entry?.source ?? '',
  };
}
