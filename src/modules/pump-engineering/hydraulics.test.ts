import { describe, expect, it } from 'vitest';
import { calculateSystem, circularArea, darcyFrictionFactor, resolveViscosity } from './hydraulics';
import type { HydraulicProject, LossElement, PipeSegment } from './model';
import { gravity } from './units';

function project(overrides: Partial<HydraulicProject> = {}): HydraulicProject {
  return {
    name: 'Analytischer Prüffall', layout: 'open-path', target: 'head', flow: 0.01,
    fluid: { name: 'Prüfflüssigkeit', density: 1000, viscosityKind: 'kinematic', viscosity: 1e-6, atmosphericPressure: 101325 },
    inlet: { kind: 'open-tank', elevation: 0, pressureReference: 'gauge' },
    outlet: { kind: 'closed-tank', elevation: 2, pressure: 19620, pressureReference: 'gauge' },
    resistance: { mode: 'sections', points: [] }, pipes: [], ...overrides,
  };
}

function pipe(overrides: Partial<PipeSegment> = {}): PipeSegment {
  return {
    id: 'pipe-1', name: 'Prüfrohr', enabled: true, startNode: 'Eintritt', endNode: 'Austritt', side: 'discharge',
    length: 50, diameter: 0.1, material: '', frictionMode: 'manual', frictionFactor: 0.025, fittings: [], ...overrides,
  };
}

function fitting(overrides: Partial<LossElement> = {}): LossElement {
  return {
    id: 'fitting-1', kind: 'custom', name: 'Eingabewiderstand', enabled: true, count: 2, method: 'zeta', value: 1,
    reference: 'pipe', source: 'Analytischer Prüffall', ...overrides,
  };
}

describe('Darcy friction and pipe losses', () => {
  it('matches the hand-worked values in the supplied project specification', () => {
    const flow = circularArea(0.1) * 2;
    const { result } = calculateSystem(project({ flow, pipes: [pipe()] }));
    const output = result!.pipes[0];

    expect(output.area).toBeCloseTo(0.007853981633974483, 14);
    expect(output.velocity).toBe(2);
    expect(output.reynolds).toBeCloseTo(200000, 8);
    expect(output.pipeLossHead).toBeCloseTo(2.5484199796, 9);
    expect(output.pressureLoss).toBeCloseTo(25000, 8);
    expect(result!.head).toBeCloseTo(6.5484199796, 9);
    expect(result!.trace.find(({ label }) => label === 'Prüfrohr · Rohrreibungsverlust')?.value).toBe(output.pipeLossHead);
  });

  it('solves the implicit Colebrook relation and interpolates across the declared transition', () => {
    const reynolds = 100000;
    const roughnessRatio = 0.001;
    const inverseRoot = 1 / Math.sqrt(darcyFrictionFactor(reynolds, roughnessRatio)!);
    expect(inverseRoot + 2 * Math.log10(roughnessRatio / 3.7 + 2.51 * inverseRoot / reynolds)).toBeCloseTo(0, 13);
    expect(darcyFrictionFactor(0, roughnessRatio)).toBeNull();
    expect(darcyFrictionFactor(1000, roughnessRatio)).toBe(0.064);
    expect(darcyFrictionFactor(2200, roughnessRatio)).toBeCloseTo(64 / 2200, 14);
    expect(darcyFrictionFactor(2320, roughnessRatio)).toBeCloseTo(64 / 2320, 14);
    expect(darcyFrictionFactor(3160, roughnessRatio)).toBeCloseTo((64 / 2320 + darcyFrictionFactor(4000, roughnessRatio)!) / 2, 14);
  });

  it('returns linear laminar losses and no velocity-based loss at zero flow', () => {
    const pipes = [pipe({ frictionMode: 'auto' })];
    const flow = circularArea(0.1) * 0.005;
    const first = calculateSystem(project({ flow, pipes })).result!;
    const second = calculateSystem(project({ flow: 2 * flow, pipes })).result!;
    const zero = calculateSystem(project({ flow: 0, pipes })).result!;

    expect(first.pipes[0].pipeLossHead).toBeGreaterThan(0);
    expect(second.lossHead).toBeCloseTo(2 * first.lossHead, 14);
    expect(zero.pipes[0]).toMatchObject({ reynolds: 0, frictionFactor: null, regime: 'stagnant', lossHead: 0 });
    expect(zero.head).toBe(4);
  });
});

describe('energy balance and inverse calculations', () => {
  it('uses absolute pressure consistently and permits negative gauge pressure and elevation', () => {
    const current = project({
      inlet: { kind: 'closed-tank', pressureReference: 'gauge', pressure: -19620, elevation: 0 },
      outlet: { kind: 'closed-tank', pressureReference: 'absolute', pressure: 101325, elevation: -1 },
    });
    const result = calculateSystem(current).result!;
    expect(result.inlet?.absolutePressure).toBe(81705);
    expect(result.pressureHead).toBe(2);
    expect(result.head).toBe(1);
    expect(calculateSystem({ ...current, target: 'outlet-pressure', specifiedHead: 1, outlet: { ...current.outlet, pressure: undefined } }).result?.targetValue).toBe(101325);
    expect(calculateSystem({ ...current, target: 'inlet-pressure', specifiedHead: 1, inlet: { ...current.inlet, pressure: undefined } }).result?.targetValue).toBe(81705);
    expect(calculateSystem({ ...current, target: 'loss', specifiedHead: 3 }).result?.targetValue).toBe(19620);
    expect(calculateSystem({ ...current, target: 'loss', specifiedHead: 0 }).result).toBeUndefined();
  });

  it('balances kinetic outlet head at a free jet and exit loss at a tank as distinct cases', () => {
    const area = circularArea(0.1);
    const exit = fitting({ kind: 'exit', count: 1 });
    const flow = 2 * area;
    const current = project({ flow, pipes: [pipe({ length: 0 })], outlet: { kind: 'free-jet', elevation: 0, pressureReference: 'gauge', area } });
    const jet = calculateSystem(current);
    expect(jet.result!.velocityHead).toBeCloseTo(2 / gravity, 13);
    expect(jet.result!.lossHead).toBe(0);

    const pipes = [pipe({ length: 0, fittings: [exit] })];
    const incompatible = calculateSystem({ ...current, pipes });
    expect(incompatible.result).toBeUndefined();
    expect(incompatible.issues.some(({ severity }) => severity === 'error')).toBe(true);

    const tank = calculateSystem({ ...current, pipes, outlet: { kind: 'open-tank', elevation: 0, pressureReference: 'gauge' } });
    expect(tank.result!.velocityHead).toBe(0);
    expect(tank.result!.lossHead).toBeCloseTo(jet.result!.head, 13);
  });

  it('infers total loss independently of incomplete optional pipe geometry', () => {
    const current = project({ target: 'loss', specifiedHead: 6, pipes: [pipe({ diameter: undefined })] });
    const { result, issues } = calculateSystem(current);

    expect(result?.lossHead).toBe(2);
    expect(result?.targetValue).toBe(19620);
    expect(result?.modelledLossHead).toBeUndefined();
    expect(issues.every(({ severity }) => severity === 'warning')).toBe(true);
    expect(issues.some(({ message }) => message.includes('Widerstandsmodell'))).toBe(true);
  });

  it('cancels boundary heads for one closed loop and ignores inactive pipe entries', () => {
    const { result } = calculateSystem(project({
      layout: 'closed-loop', flow: circularArea(0.1), pipes: [pipe(), pipe({ id: 'inactive', enabled: false, diameter: undefined })],
    }));
    expect(result!.pipes).toHaveLength(1);
    expect(result!.staticHead).toBe(0);
    expect(result!.head).toBe(result!.pipes[0].pipeLossHead);
  });

  it('uses the loop datum for local pressure without adding static head to the system', () => {
    const current = project({ layout: 'closed-loop', pipes: [pipe()] });
    const unreferenced = calculateSystem({ ...current, fluid: { ...current.fluid, atmosphericPressure: undefined } }).result;
    const referenced = calculateSystem({ ...current, loopReference: true, loopBoundary: { kind: 'pipe-section', elevation: 8,
      area: 0.02, pressure: 250_000, pressureReference: 'absolute' } }).result;

    expect(unreferenced?.head).toBeGreaterThan(0);
    expect(unreferenced?.inlet).toBeUndefined();
    expect(referenced?.head).toBeCloseTo(unreferenced!.head);
    expect(referenced?.inlet?.absolutePressure).toBe(250_000);
    const incomplete = calculateSystem({ ...current, loopReference: true });
    expect(incomplete.result?.head).toBeCloseTo(unreferenced!.head);
    expect(incomplete.result?.inlet).toBeUndefined();
    expect(incomplete.issues).toContainEqual(expect.objectContaining({ severity: 'warning', fields: ['loop.pressure'] }));
  });

  it('returns issues for incomplete inputs and marks an endpoint below the vapor pressure', () => {
    expect(calculateSystem(project({ flow: undefined }))).toMatchObject({ issues: [{ severity: 'missing' }] });
    expect(calculateSystem(project({ flow: NaN }))).toMatchObject({ issues: [{ severity: 'error' }] });
    expect(calculateSystem(project({ pipes: [pipe({ diameter: 0 })] })).result).toBeUndefined();
    expect(calculateSystem(project({ pipes: [pipe({ frictionMode: 'auto' })] })).result).toBeUndefined();

    const current = project();
    const { issues, result } = calculateSystem({ ...current,
      outlet: { kind: 'closed-tank', elevation: 0, pressure: 1200, pressureReference: 'absolute' },
      fluid: { ...current.fluid, vaporPressure: 2000 },
    });
    expect(result).toBeDefined();
    expect(issues.some(({ severity }) => severity === 'critical')).toBe(true);
  });
});

describe('alternative resistance models', () => {
  it('uses local reference area and direct, quadratic and diffuser loss methods with one flow', () => {
    const area = 0.01;
    const flow = 2 * area;
    const fittings = [
      fitting({ reference: 'area', referenceSize: area }),
      fitting({ id: 'measured', method: 'pressure', count: 1, value: 9810 }),
      fitting({ id: 'head', method: 'head', count: 1, value: 2 }),
      fitting({ id: 'curve', method: 'coefficient', count: 1, value: 5000 }),
      fitting({ id: 'diffuser', kind: 'diffuser', method: 'diffuser', count: 1, value: 0.5, reference: 'area', referenceSize: area, outletArea: 2 * area }),
    ];
    const { result, issues } = calculateSystem(project({ flow, pipes: [pipe({ length: 0, fittings })] }));
    expect(result!.pipes[0].fittings[0].velocity).toBe(2);
    expect(result!.pipes[0].fittings[4].zeta).toBeCloseTo(0.375, 12);
    expect(result!.lossHead).toBeCloseTo(4 / gravity + 1 + 2 + 2 + 0.75 / gravity, 12);
    expect(issues.filter(({ severity }) => severity === 'warning').length).toBeGreaterThanOrEqual(2);
  });

  it('warns about an explicitly assigned finite loss at zero flow', () => {
    const { result, issues } = calculateSystem(project({ flow: 0, pipes: [pipe({ fittings: [fitting({ method: 'head', count: 1, value: 2 })] })] }));
    expect(result?.pipes[0].pipeLossHead).toBe(0);
    expect(result?.pipes[0].fittings[0].zeta).toBeNull();
    expect(result?.lossHead).toBe(2);
    expect(issues.some(({ severity, message }) => severity === 'warning' && message.includes('Q = 0'))).toBe(true);
  });

  it('interpolates tabulated head loss without extrapolating and keeps velocity head separate', () => {
    const current = project({
      flow: 0.01, outlet: { kind: 'free-jet', elevation: 0, pressureReference: 'gauge', area: 0.005 },
      resistance: { mode: 'table', points: [{ flow: 0.02, head: 3 }, { flow: 0, head: 1 }] },
    });
    expect(calculateSystem(current).result?.head).toBeCloseTo(2 + 2 / gravity, 13);
    expect(calculateSystem({ ...current, flow: 0.03 }).result).toBeUndefined();
    expect(calculateSystem({ ...current, resistance: { mode: 'quadratic', coefficient: 20000, points: [] } }).result?.head).toBeCloseTo(2 + 2 / gravity, 13);
  });

  it('uses an explicit downstream loss percentage without counting a modeled suction pipe twice', () => {
    const current = project({ flow: 0.01, pipes: [pipe()], resistance: { mode: 'sections', points: [], suctionPercent: 30 } });
    const result = calculateSystem(current).result!;
    expect(result.lossHead).toBeCloseTo(1.3 * result.pipes[0].lossHead, 13);
    const withSuction = calculateSystem({ ...current, pipes: [...current.pipes, pipe({ id: 'suction', side: 'suction' })] });
    expect(withSuction.result?.pipes).toHaveLength(1);
    expect(withSuction.result?.lossHead).toBe(result.lossHead);
    expect(withSuction.issues.some(({ severity, message }) => severity === 'warning' && message.includes('Saugverlust'))).toBe(true);
  });

  it('converts both viscosity input modes using density', () => {
    const fluid = project().fluid;
    expect(resolveViscosity(fluid)).toEqual({ dynamic: 0.001, kinematic: 1e-6 });
    expect(resolveViscosity({ ...fluid, viscosityKind: 'dynamic', viscosity: 0.001 })).toEqual({ dynamic: 0.001, kinematic: 1e-6 });
  });
});
