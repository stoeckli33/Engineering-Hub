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
  material: string;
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
  pumpSetup?: PumpSetup;
  parallelSetup?: ParallelSetup;
  pipes: PipeSegment[];
  resistance: {
    mode: 'sections' | 'quadratic' | 'table';
    coefficient?: number;
    points: ResistancePoint[];
    suctionPercent?: number;
  };
  target: 'head' | 'outlet-pressure' | 'inlet-pressure' | 'loss';
  specifiedHead?: number;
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
