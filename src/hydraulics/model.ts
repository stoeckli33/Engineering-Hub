import type { HydraulicDiagram } from './diagram';

export type BoundaryKind = 'open-tank' | 'closed-tank' | 'free-jet' | 'pipe-section';
export type PressureReference = 'absolute' | 'gauge';
export type VesselMode = 'open-tanks' | 'closed-tanks';
export type FrictionCorrelation = 'colebrook' | 'churchill' | 'haaland' | 'swamee-jain';

export interface Boundary {
  kind: BoundaryKind;
  elevation?: number;
  pressure?: number;
  pressureReference: PressureReference;
  area?: number;
}

export interface Fluid {
  name: string;
  temperature?: number;
  density?: number;
  viscosityKind: 'dynamic' | 'kinematic';
  viscosity?: number;
  vaporPressure?: number;
  atmosphericPressure?: number;
  solidsFraction?: number;
  solidsDensity?: number;
  heatCapacity?: number;
}

export type LossKind = 'straight' | 'entrance' | 'exit' | 'elbow-90' | 'elbow-45' | 'tee-run' | 'tee-branch'
  | 'gate' | 'stop-valve' | 'ball-valve' | 'check-valve' | 'expansion' | 'contraction' | 'diffuser' | 'venturi' | 'custom'
  | 'elbow-long-radius' | 'elbow-crane' | 'elbow-darby' | 'elbow-threaded' | 'tee-threaded' | 'check-lift'
  | 'butterfly-valve' | 'control-valve' | 'nozzle' | 'equipment' | 'contraction-crane' | 'filter' | 'strainer'
  | 'entrance-rounded' | 'expansion-crane' | 'gate-open' | 'ball-full' | 'globe-open' | 'check-swing'
  | 'elbow-45-crane' | 'elbow-90-crane' | 'tee-run-crane' | 'tee-branch-crane' | 'butterfly-open';

export const lossMethods = ['zeta', 'pressure', 'head', 'coefficient', 'diffuser', 'kv', 'cv', 'pressure-at-flow', 'sudden-expansion',
  'crane', 'hooper', 'darby', 'contraction', 'gradual-expansion', 'valve-position'] as const;

export interface LossElement {
  id: string;
  kind: LossKind;
  name: string;
  enabled: boolean;
  count?: number;
  method: typeof lossMethods[number];
  value?: number;
  referenceFlow?: number;
  sizeCoefficient?: number;
  nominalSizeInches?: number;
  laminarCoefficient?: number;
  coneAngle?: number;
  opening?: number;
  valveCharacteristic?: 'linear' | 'equal-percentage';
  rangeability?: number;
  reference: 'pipe' | 'diameter' | 'area';
  referenceSize?: number;
  outletArea?: number;
  source: string;
  catalogId?: string;
  connectionDn?: number;
  manufacturer?: string;
  article?: string;
  notes?: string;
  componentCategory?: 'valve' | 'fitting';
}

export interface PipeSegment {
  id: string;
  name: string;
  enabled: boolean;
  startNode: string;
  endNode: string;
  side: 'suction' | 'discharge' | 'intermediate';
  length?: number;
  diameter?: number;
  roughness?: number;
  dimension?: { mode?: 'direct'; recordId?: string; outerDiameter?: number; wall?: number; innerDiameter?: number };
  roughnessId?: string;
  materialId?: string;
  material: string;
  elevationChange?: number;
  startElevation?: number;
  endElevation?: number;
  frictionMode: 'auto' | 'manual';
  frictionCorrelation?: FrictionCorrelation;
  frictionFactor?: number;
  fittings: LossElement[];
}

export interface ResistancePoint {
  id?: string;
  flow?: number;
  head?: number;
}

export interface PumpPoint {
  flow: number;
  head: number;
  efficiency?: number;
  required?: number;
  shaft?: number;
}

export interface PumpCurveRow { id: string; values: Partial<PumpPoint> }
export interface HydraulicPump { id: string; curve: PumpCurveRow[] }

export interface PumpSetup {
  primary: HydraulicPump;
  secondary?: HydraulicPump;
  connection?: 'series' | 'parallel';
  useCombined?: boolean;
  speeds?: { reference?: number; adjusted?: number };
}

export interface ParallelBranch {
  id: string;
  name: string;
  pipes: PipeSegment[];
  outlet?: Boundary;
}

export interface ParallelSetup {
  branches: ParallelBranch[];
  separate: boolean;
  driver: 'flow' | 'head';
  head?: number;
  maximum?: number;
}

export interface ElevationSetup {
  mode: 'automatic' | 'manual';
  manualHead?: number;
  inletOffset?: number;
  pumpOffset?: number;
  outletOffset?: number;
}

export const npshFields = ['flow', 'density', 'temperature', 'atmosphere', 'vapour', 'inletPressure-absolute', 'inletPressure-gauge',
  'flangePressure-absolute', 'flangePressure-gauge', 'inletVelocity', 'flangeVelocity', 'area', 'heightDifference', 'loss', 'pipeLoss', 'fittingLoss', 'required', 'npsh3'] as const;
export type NpshField = typeof npshFields[number];

export interface NpshSettings {
  method?: 'inlet' | 'flange';
  source?: 'soll' | 'ist' | 'bep' | 'manual';
  inletKind?: 'open-tank' | 'closed-tank' | 'pipe-section';
  pressureReference?: PressureReference;
  medium?: 'water' | 'other';
  overrides?: Partial<Record<NpshField, number | null>>;
}

export interface HydraulicProject {
  name: string;
  diagram?: HydraulicDiagram;
  fluid: Fluid;
  flow?: number;
  layout: 'open-path' | 'closed-loop';
  vesselMode?: VesselMode;
  inlet: Boundary;
  outlet: Boundary;
  loopReference?: boolean;
  loopBoundary?: Boundary;
  pumpElevation?: number;
  elevation?: ElevationSetup;
  npsh?: NpshSettings;
  npshReferenceOffset?: number;
  pumpSetup?: PumpSetup;
  parallelSetup?: ParallelSetup;
  pipes: PipeSegment[];
  resistance: {
    mode: 'sections' | 'quadratic' | 'table';
    coefficient?: number;
    points: ResistancePoint[];
    suctionPercent?: number;
    suctionPercentEnabled?: boolean;
  };
  target: 'head' | 'outlet-pressure' | 'inlet-pressure' | 'loss';
  specifiedHead?: number;
}

export function isLumpedSuctionActive(resistance: HydraulicProject['resistance']) {
  return resistance.mode === 'sections' && (resistance.suctionPercentEnabled ?? resistance.suctionPercent !== undefined);
}

let nextId = 0;

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `hydraulic-${Date.now()}-${++nextId}`;
}

export function createPipe(): PipeSegment {
  return {
    id: newId(), name: 'Rohrleitung', enabled: true, startNode: '', endNode: '', side: 'discharge',
    material: '', frictionMode: 'auto', fittings: [],
  };
}

export function createPumpCurveRows(): PumpCurveRow[] {
  return Array.from({ length: 3 }, () => ({ id: newId(), values: {} }));
}

export function createHydraulicPump(): HydraulicPump {
  return { id: newId(), curve: createPumpCurveRows() };
}
