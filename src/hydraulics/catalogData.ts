import { newId, type HydraulicPump } from './model';
import { waterAt20C } from './referenceData';

export interface MaterialReference { id: string; name: string; roughness?: number; density?: number; source: string }
export const materialLibrary: readonly MaterialReference[] = [
  { id: 'commercial-steel', name: 'Handelsstahl, neu', roughness: 0.0000457, source: 'Crane TP-410, Referenzrauheit' },
];

export interface PipeReference { id: string; dn: number; outerDiameter: number; wall: number; schedule: string; materialId: string; source: string }
export const pipeLibrary: readonly PipeReference[] = [
  { id: 'steel-40-25', dn: 25, outerDiameter: 0.0334, wall: 0.00338, schedule: '40', materialId: 'commercial-steel', source: 'ASME B36.10M' },
  { id: 'steel-40-50', dn: 50, outerDiameter: 0.0603, wall: 0.00391, schedule: '40', materialId: 'commercial-steel', source: 'ASME B36.10M' },
  { id: 'steel-40-80', dn: 80, outerDiameter: 0.0889, wall: 0.00549, schedule: '40', materialId: 'commercial-steel', source: 'ASME B36.10M' },
  { id: 'steel-40-100', dn: 100, outerDiameter: 0.1143, wall: 0.00602, schedule: '40', materialId: 'commercial-steel', source: 'ASME B36.10M' },
];
export const innerDiameter = (pipe: PipeReference) => pipe.outerDiameter - 2 * pipe.wall;

export const mediumReferences = [{ id: 'water-20c', fluid: waterAt20C, kinematicViscosity: waterAt20C.viscosity! / waterAt20C.density! }] as const;

export interface PumpReference { id: string; name: string; speed: number; points: ReadonlyArray<HydraulicPump['curve'][number]['values']>; source: string }
export const pumpLibrary: readonly PumpReference[] = [{ id: 'synthetic-water', name: 'Beispielkennlinie Wasserpumpe', speed: 1450, source: 'Synthetische Beispielwerte des Engineering-Hubs',
  points: [{ flow: 0, head: 24 }, { flow: 0.01, head: 19, efficiency: 0.68, required: 2.5 }, { flow: 0.02, head: 8, efficiency: 0.56, required: 4 }] }];

export function instantiatePump(reference: PumpReference, id = newId()): HydraulicPump {
  return { id, curve: reference.points.map((values) => ({ id: newId(), values: { ...values } })) };
}
