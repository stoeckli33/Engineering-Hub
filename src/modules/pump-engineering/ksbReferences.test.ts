import { describe, expect, it } from 'vitest';
import { calculateSystem, circularArea } from './hydraulics';
import { createPipe, type HydraulicProject, type LossElement } from './model';
import { createFitting, waterAt20C } from './referenceData';
import { toSI, units } from './units';

const flow = toSI(200, units.flow[0]);
const diameter = 0.2101;
const area = circularArea(diameter);

function referenceProject(overrides: Partial<HydraulicProject> = {}): HydraulicProject {
  return {
    name: 'KSB – Auslegung von Kreiselpumpen',
    fluid: { ...waterAt20C, viscosityKind: 'kinematic', viscosity: 1e-6 },
    flow,
    layout: 'open-path',
    inlet: { kind: 'open-tank', elevation: 0, pressureReference: 'gauge' },
    outlet: { kind: 'pipe-section', elevation: 0, pressure: 0, pressureReference: 'gauge', area },
    pipes: [],
    resistance: { mode: 'sections', points: [] },
    target: 'head',
    ...overrides,
  };
}

describe('KSB – Auslegung von Kreiselpumpen', () => {
  it('reproduces the Bernoulli balance from example 8.5, PDF page 76, equation (5)', () => {
    const knownLoss: LossElement = {
      ...createFitting(), method: 'head', value: 3.48, source: 'KSB, Beispiel 8.5, S. 76',
    };
    const { result } = calculateSystem(referenceProject({
      outlet: { kind: 'pipe-section', elevation: 11, pressure: 420_000, pressureReference: 'gauge', area },
      pipes: [{ ...createPipe(), diameter, length: 0, frictionMode: 'manual', frictionFactor: 0, fittings: [knownLoss] }],
    }));

    expect(result?.geodeticHead).toBe(11);
    expect(result?.pressureHead).toBeCloseTo(42.89, 2);
    expect(result?.velocityHead).toBeCloseTo(0.13, 2);
    expect(result?.lossHead).toBe(3.48);
    expect(result?.head).toBeCloseTo(57.50, 2);
  });

  it('recovers the reference pipe loss and allows for the rounded friction chart in example 8.9, PDF page 76', () => {
    const pipe = { ...createPipe(), diameter, length: 6, roughness: 0.00005 };
    const automatic = calculateSystem(referenceProject({ pipes: [pipe] })).result?.pipes[0];
    const fromChart = calculateSystem(referenceProject({
      pipes: [{ ...pipe, frictionMode: 'manual', frictionFactor: 0.016 }],
    })).result?.pipes[0];

    expect(automatic?.velocity).toBeCloseTo(1.60, 2);
    expect(Math.abs((automatic?.reynolds ?? 0) - 337_000)).toBeLessThan(500);
    // KSB reads λ ≈ 0.016 and Hᵥ ≈ 0.060 m from figures 10 and 11.
    expect(automatic?.frictionFactor).toBeCloseTo(0.016, 3);
    expect(Math.abs((automatic?.pipeLossHead ?? 0) - 0.060)).toBeLessThan(0.002);
    expect(fromChart?.pipeLossHead).toBeCloseTo(0.060, 3);
  });

  it('reproduces the local loss sum from example 8.15, PDF page 77, equation (15)', () => {
    const fittings: LossElement[] = [
      { ...createFitting('gate'), value: 0.20 },
      { ...createFitting('elbow-90'), value: 0.10 },
      { ...createFitting('check-valve'), value: 2.0 },
      { ...createFitting('contraction'), value: 0.21 },
    ].map((fitting) => ({ ...fitting, source: 'KSB, Beispiel 8.15, S. 77' }));
    const { result } = calculateSystem(referenceProject({
      pipes: [{ ...createPipe(), diameter, length: 0, frictionMode: 'manual', frictionFactor: 0, fittings }],
    }));

    expect(result?.pipes[0].fittings.reduce((sum, fitting) => sum + (fitting.zeta ?? 0), 0)).toBeCloseTo(2.51);
    // The worked example substitutes v = 1.60 m/s, rounded before squaring.
    expect(Math.abs((result?.lossHead ?? 0) - 0.328)).toBeLessThan(0.001);
  });
});
