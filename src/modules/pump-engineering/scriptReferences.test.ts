import { describe, expect, it } from 'vitest';
import { calculateSystem } from './hydraulics';
import type { HydraulicProject, LossElement, PipeSegment } from './model';

const water: HydraulicProject['fluid'] = {
  name: 'Wasser', density: 1000, viscosityKind: 'kinematic', viscosity: 1e-6, atmosphericPressure: 100000,
};
const referenceSection = { enabled: true, side: 'discharge', material: '' } as const;
const exerciseSource = 'Anlagenberechnung – Berechnungen, Beispiele und Lösungen';

describe('Anlagenberechnung nach dem Übungsskript', () => {
  it('rechnet die Diffusor- und Krümmerverluste aus Beispiel 1 nach (PDF S. 21 und 59)', () => {
    const diffuser: LossElement = {
      id: 'diffuser', name: 'Venturidiffusor', kind: 'diffuser', enabled: true, count: 1,
      method: 'diffuser', value: 0.825, reference: 'area', referenceSize: 4120e-6, outletArea: 248e-4,
      source: exerciseSource,
    };
    const bends: LossElement = {
      id: 'bends', name: 'Vier Krümmer zusammen', kind: 'custom', enabled: true, count: 1,
      method: 'coefficient', value: 510, reference: 'pipe', source: exerciseSource,
    };
    const pipe: PipeSegment = {
      ...referenceSection, id: 'loop', name: 'Kühlkreislauf', startNode: 'B', endNode: 'B',
      diameter: Math.sqrt(4 * 248e-4 / Math.PI), length: 0, frictionMode: 'manual', frictionFactor: 0,
      fittings: [diffuser, bends],
    };
    const boundary = { kind: 'open-tank', elevation: 0, pressureReference: 'gauge' } as const;
    const { result } = calculateSystem({
      name: 'Kleinprüfstand', target: 'head', layout: 'closed-loop', flow: 22e-3, fluid: water,
      inlet: boundary, outlet: boundary, pipes: [pipe], resistance: { mode: 'sections', points: [] },
    });

    expect(result?.staticHead).toBe(0);
    expect(result?.pipes[0].fittings[0].lossHead).toBeCloseTo(0.247, 3);
    expect(result?.pipes[0].fittings[1].lossHead).toBeCloseTo(0.247, 3);
    expect(result?.head).toBeCloseTo(0.49, 2);
  });

  it('rechnet die Förderhöhe aus Beispiel 5 mit Saugverlustanteil nach (PDF S. 29 und 69)', () => {
    const fittings: LossElement[] = [
      {
        id: 'bends', name: 'Krümmer', kind: 'elbow-90', enabled: true, count: 8,
        method: 'zeta', value: 0.3, reference: 'pipe', source: exerciseSource,
      },
      {
        id: 'exit', name: 'Austritt in den Kessel', kind: 'exit', enabled: true, count: 1,
        method: 'zeta', value: 1, reference: 'pipe', source: exerciseSource,
      },
    ];
    const dischargePipe: PipeSegment = {
      ...referenceSection, id: 'discharge', name: 'Druckleitung', startNode: 'Pumpe', endNode: 'B',
      diameter: 0.05, length: 50, roughness: 0.05 / 1000, frictionMode: 'manual', frictionFactor: 0.022,
      fittings,
    };
    const { result } = calculateSystem({
      name: 'Kondensatpumpe', target: 'head', layout: 'open-path', flow: 15 / 3600, fluid: water,
      inlet: { kind: 'closed-tank', elevation: 8.3, pressureReference: 'absolute', pressure: 1962 },
      outlet: { kind: 'closed-tank', elevation: 15, pressureReference: 'gauge', pressure: 9e5 },
      pipes: [dischargePipe], resistance: { mode: 'sections', points: [], suctionPercent: 30 },
    });

    expect(result?.outlet?.absolutePressure).toBe(1e6);
    expect(result?.velocityHead).toBe(0);
    expect(result?.pipes[0].lossHead).toBeCloseTo(5.83, 2);
    expect(result?.lossHead).toBeCloseTo(7.58, 2);
    expect(result?.head).toBeCloseTo(116, 0);
  });

  it('rechnet die laminare Anlagenkennlinie aus Beispiel 18 nach (PDF S. 54 und 97–98)', () => {
    const dischargePipe: PipeSegment = {
      ...referenceSection, id: 'discharge', name: 'Öldruckleitung', startNode: 'Vorratsbehälter', endNode: 'Druckkessel',
      diameter: 0.02, length: 25, roughness: 0.0001, frictionMode: 'auto', fittings: [],
    };
    const project: HydraulicProject = {
      name: 'Zahnradpumpe', target: 'head', layout: 'open-path',
      fluid: { ...water, name: 'Viskoses Öl', density: 900, viscosity: 200e-6 },
      inlet: { kind: 'open-tank', elevation: 1, pressureReference: 'gauge' },
      outlet: { kind: 'closed-tank', elevation: 4, pressureReference: 'gauge', pressure: 1e6 },
      pipes: [dischargePipe], resistance: { mode: 'sections', points: [] },
    };
    const zero = calculateSystem({ ...project, flow: 0 }).result;
    const designFlow = calculateSystem({ ...project, flow: 16.4 / 60000 }).result;
    const maximumFlow = calculateSystem({ ...project, flow: 18 / 60000 }).result;

    expect(zero?.head).toBeCloseTo(116.26, 2);
    expect(maximumFlow?.pipes[0]).toMatchObject({ regime: 'laminar' });
    expect(maximumFlow?.pipes[0].reynolds).toBeCloseTo(95.49, 2);
    expect(designFlow && designFlow.lossHead / 16.4).toBeCloseTo(2.163, 3);
    // The pump-curve intersection in the script is a graphical estimate (H ≈ 150 m).
    expect(designFlow?.head).toBeCloseTo(151.74, 2);
  });
});
