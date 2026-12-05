export type BoundaryKind = 'open-tank' | 'closed-tank' | 'free-jet' | 'pipe-section';
export type PressureReference = 'absolute' | 'gauge';
export type VesselMode = 'open-tanks' | 'closed-tanks';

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
  | 'gate' | 'stop-valve' | 'ball-valve' | 'check-valve' | 'expansion' | 'contraction' | 'diffuser' | 'venturi' | 'custom';

export interface LossElement {
  id: string;
  kind: LossKind;
  name: string;
  enabled: boolean;
  count?: number;
  method: 'zeta' | 'pressure' | 'head' | 'coefficient' | 'diffuser';
  value?: number;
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
  frictionFactor?: number;
  fittings: LossElement[];
}

export interface ResistancePoint {
  id?: string;
  flow?: number;
  head?: number;
}

export interface HydraulicProject {
  name: string;
  fluid: Fluid;
  flow?: number;
  layout: 'open-path' | 'closed-loop';
  vesselMode?: VesselMode;
  inlet: Boundary;
  outlet: Boundary;
  loopReference?: boolean;
  loopBoundary?: Boundary;
  pumpElevation?: number;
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
