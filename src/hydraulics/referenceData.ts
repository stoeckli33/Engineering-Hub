import { newId, type Fluid, type LossElement, type LossKind } from './model';

export const sources = {
  bernoulli: 'https://www.energy.gov/sites/default/files/2026-04/DOE-HDBK-1012-92_VOL3.pdf#page=47',
  energyBalance: 'https://www.usbr.gov/tsc/techreferences/designstandards-datacollectionguides/finalds-pdfs/DS14-4wMIR.pdf#page=81',
  losses: 'https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P10113EM.TXT',
  colebrook: 'https://doi.org/10.1680/ijoti.1939.13150',
  water: 'https://webbook.nist.gov/chemistry/fluid/',
  valveFlow: 'https://www.spiraxsarco.com/learn-about-steam/control-hardware-electric-pneumatic-actuation/control-valve-sizing-for-water-systems',
  churchill: 'https://jglobal.jst.go.jp/en/detail?JGLOBAL_ID=201002062933769869',
  fittingCorrelations: 'https://fluids.readthedocs.io/fluids.fittings.html',
};

export const waterAt20C: Fluid = {
  name: 'Wasser (20 °C)', temperature: 293.15, density: 998.2, viscosityKind: 'dynamic', viscosity: 0.001002,
  vaporPressure: 2339, atmosphericPressure: 101325, heatCapacity: 4182,
};

export const mediaLibrary = [waterAt20C] as const;

export interface CatalogEntry {
  id: LossKind;
  label: string;
  zeta?: number;
  source?: string;
  method?: LossElement['method'];
  defaults?: Partial<Pick<LossElement, 'value' | 'laminarCoefficient' | 'sizeCoefficient' | 'coneAngle'>>;
}

const documentedDefaults = 'TU Graz, Auslegung von Pumpen und Anlagen, S. 70';
const epanetDefaults = 'US EPA, EPANET 2.2, Tabelle der Einzelverlustbeiwerte (typische Richtwerte)';
const hooperSource = 'Hooper 2-K, über öffentlich dokumentierte Koeffizienten in fluids.fittings';

const catalogEntries: readonly CatalogEntry[] = [
  { id: 'straight', label: 'Gerade Rohrleitung (zusätzlicher lokaler Widerstand)' },
  { id: 'entrance', label: 'Scharfkantiger Rohreintritt', zeta: 0.5, source: documentedDefaults },
  { id: 'entrance-rounded', label: 'Gut gerundeter Rohreintritt (r/D ≥ 0.15)', zeta: 0.04, source: 'Crane TP-410, gerundeter Rohreintritt bei r/D ≥ 0.15' },
  { id: 'exit', label: 'Austritt in grossen Behälter', zeta: 1, source: documentedDefaults },
  { id: 'elbow-90', label: 'Rohrbogen 90°' },
  { id: 'elbow-45', label: 'Rohrbogen 45°' },
  { id: 'elbow-90-crane', label: 'Rohrbogen 90°, Standardradius · Crane', method: 'crane', defaults: { value: 30 }, source: 'Crane TP-410, äquivalente Länge für geflanschten oder geschweissten Standardbogen' },
  { id: 'elbow-45-crane', label: 'Rohrbogen 45°, Standardradius · Crane', method: 'crane', defaults: { value: 16 }, source: 'Crane TP-410, äquivalente Länge' },
  { id: 'elbow-long-radius', label: 'Rohrbogen 90° mit langem Radius', zeta: 0.6, source: epanetDefaults },
  { id: 'elbow-crane', label: 'Rohrbogen 90°, langer Radius · Crane', method: 'crane', defaults: { value: 14 }, source: 'Crane TP-410, L_eq/D für geschweissten Bogen mit r/D = 1.5' },
  { id: 'elbow-darby', label: 'Rohrbogen 90°, langer Radius · Darby', method: 'darby', defaults: { value: 0.071, laminarCoefficient: 800, sizeCoefficient: 4.2 }, source: 'Darby 3-K, Langradiusbogen r/D = 1.5' },
  { id: 'elbow-threaded', label: 'Rohrbogen 90°, geschraubt · Hooper', method: 'hooper', defaults: { value: 0.4, laminarCoefficient: 800 }, source: hooperSource },
  { id: 'tee-run', label: 'T-Stück Durchgang' },
  { id: 'tee-branch', label: 'T-Stück Abzweigung' },
  { id: 'tee-run-crane', label: 'T-Stück, nur Durchgang · Crane', method: 'crane', defaults: { value: 20 }, source: 'Crane TP-410, Durchgang bei geflanschtem oder geschweisstem T-Stück' },
  { id: 'tee-branch-crane', label: 'T-Stück, nur Abzweigung · Crane', method: 'crane', defaults: { value: 60 }, source: 'Crane TP-410, Abzweigung bei geflanschtem oder geschweisstem T-Stück' },
  { id: 'tee-threaded', label: 'T-Stück Durchgang, geschraubt · Hooper', method: 'hooper', defaults: { value: 0.1, laminarCoefficient: 200 }, source: hooperSource },
  { id: 'gate', label: 'Schieber' },
  { id: 'gate-open', label: 'Schieber, ganz geöffnet · Crane', method: 'crane', defaults: { value: 8 }, source: 'Crane TP-410, äquivalente Länge' },
  { id: 'stop-valve', label: 'Absperrventil' },
  { id: 'globe-open', label: 'Geradsitzventil, ganz geöffnet · Crane', method: 'crane', defaults: { value: 340 }, source: 'Crane TP-410, äquivalente Länge' },
  { id: 'ball-valve', label: 'Kugelhahn' },
  { id: 'ball-full', label: 'Kugelhahn, voller Durchgang und ganz geöffnet · Crane', method: 'crane', defaults: { value: 3 }, source: 'Crane TP-410, äquivalente Länge' },
  { id: 'check-valve', label: 'Rückschlagventil' },
  { id: 'check-swing', label: 'Rückschlagklappe, ganz geöffnet · Crane', method: 'crane', defaults: { value: 100 }, source: 'Crane TP-410, äquivalente Länge' },
  { id: 'check-lift', label: 'Hub-Rückschlagventil · Hooper', method: 'hooper', defaults: { value: 10, laminarCoefficient: 2000 }, source: hooperSource },
  { id: 'butterfly-valve', label: 'Absperrklappe' },
  { id: 'butterfly-open', label: 'Absperrklappe, ganz geöffnet · Hooper', method: 'hooper', defaults: { value: 0.25, laminarCoefficient: 800 }, source: 'Hooper 2-K, Referenzprofil für voll geöffnete Absperrklappen' },
  { id: 'control-valve', label: 'Drossel- oder Regelventil', method: 'kv' },
  { id: 'expansion', label: 'Querschnittserweiterung', method: 'sudden-expansion' },
  { id: 'expansion-crane', label: 'Konische Querschnittserweiterung · Crane', method: 'gradual-expansion', source: 'Crane TP-410, konische Erweiterung' },
  { id: 'contraction', label: 'Querschnittsverengung' },
  { id: 'contraction-crane', label: 'Querschnittsverengung (Crane)', method: 'contraction', defaults: { coneAngle: Math.PI } },
  { id: 'diffuser', label: 'Diffusor' },
  { id: 'venturi', label: 'Venturirohr' },
  { id: 'nozzle', label: 'Düse' },
  { id: 'equipment', label: 'Apparat oder Wärmetauscher', method: 'pressure-at-flow' },
  { id: 'filter', label: 'Filter', method: 'pressure-at-flow' },
  { id: 'strainer', label: 'Sieb oder Schmutzfänger', method: 'pressure-at-flow' },
  { id: 'custom', label: 'Benutzerdefinierter Widerstand' },
];

export type ComponentCategory = 'Rohrformen' | 'Ventile' | 'Querschnitte' | 'Apparate' | 'Eigene';

function categoryOf(id: LossKind): ComponentCategory {
  if (/^(elbow|tee|straight)/.test(id)) return 'Rohrformen';
  if (/^(gate|stop|ball|check|butterfly|control|globe)/.test(id)) return 'Ventile';
  if (/^(entrance|exit|expansion|contraction|diffuser|venturi|nozzle)/.test(id)) return 'Querschnitte';
  return id === 'custom' ? 'Eigene' : 'Apparate';
}

export type ComponentDefinition = CatalogEntry & { category: ComponentCategory; symbol: LossKind; description: string };

export const lossCatalog: readonly ComponentDefinition[] = catalogEntries.map((entry) => ({
  ...entry, category: categoryOf(entry.id), symbol: entry.id,
  description: entry.source ?? 'Kennwert oder Herstellerdaten für die gewählte Ausführung eingeben.',
}));

export function createFitting(kind: LossKind = 'custom'): LossElement {
  const entry = lossCatalog.find((item) => item.id === kind);
  return {
    id: newId(), kind, name: entry?.label ?? 'Benutzerdefinierter Widerstand', enabled: true, count: 1,
    method: entry?.method ?? (kind === 'diffuser' ? 'diffuser' : 'zeta'), value: entry?.zeta, reference: 'pipe', source: entry?.source ?? '',
    ...entry?.defaults,
  };
}
