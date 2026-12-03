import { describe, expect, it } from 'vitest';
import { curveValues, sampleCurve } from './curve';
import { exercise11, exercise16, exercise16Reverse, exercise2, exercisePipe, exerciseProjects, tank } from './exerciseProjects';
import { absolutePressure, calculateSystem, pressureFromAbsolute } from './hydraulics';
import { solveInverse } from './inverse';
import { solveLocal } from './localHydraulics';
import { balanceThrottle, solveParallel } from './parallel';
import { fromSI, toSI, units } from './units';

describe('reproduzierbare Anlagenanteile aus TU Graz', () => {
  for (const fixture of exerciseProjects) {
    it(`berechnet Beispiel ${fixture.id}, ${fixture.part}`, () => {
      const { result } = calculateSystem(fixture.create());
      expect(result).toBeDefined();
      expect(Math.abs(result!.head - fixture.expected)).toBeLessThanOrEqual(fixture.tolerance);
      expect(result!.staticHead + result!.dynamicHead).toBeCloseTo(result!.head, 12);
      expect(result!.pressureLoss).toBeGreaterThanOrEqual(0);
    });
  }

  it('verteilt bei dem grafisch abgelesenen Gesamtstrom aus Beispiel 2 auf zwei freie Ausläufe', () => {
    const { main, branches } = exercise2();
    const { result } = solveParallel(main, branches, { flow: main.flow! });
    expect(result).toBeDefined();
    expect(result!.branches[0].flow * 3600).toBeCloseTo(56, 0);
    expect(result!.branches[1].flow * 3600).toBeCloseTo(45, 0);
    expect(result!.head).toBeCloseTo(82, 0);
    expect(Math.abs(result!.massResidual)).toBeLessThan(1e-8);
    expect(result!.branches[0].head).toBeCloseTo(result!.branches[1].head, 8);
  });

  it('löst Volumenstrom und Durchmesser für freies Gefälle in Beispiel 11', () => {
    const project = exercise11();
    const flow = solveInverse(project, { head: 0, minimum: 0, maximum: 300 / 3600 }).root;
    expect(flow).toBeDefined();
    expect(Math.abs(flow!.value * 3600 - 162)).toBeLessThan(1);
    expect(calculateSystem({ ...project, flow: flow!.value }).result?.head).toBeCloseTo(0, 6);
    const rough = { ...project, pipes: [{ ...project.pipes[0], roughness: 0.0015 }] };
    const diameter = solveInverse(rough, { head: 0, minimum: 0.12, maximum: 0.3, pipeId: rough.pipes[0].id }).root;
    expect(diameter).toBeDefined();
    expect(Math.abs(diameter!.value * 1000 - 193.5)).toBeLessThan(1.2);
    expect(calculateSystem({ ...rough, pipes: [{ ...rough.pipes[0], diameter: diameter!.value }] }).result?.head).toBeCloseTo(0, 6);
  });

  it('kalibriert die alte Rauheit in Beispiel 11 bei bekannter Lieferfähigkeit', () => {
    const project = exercise11();
    const roughness = solveInverse({ ...project, flow: 100 / 3600 }, { head: 0, minimum: 0, maximum: 0.005, pipeId: project.pipes[0].id, property: 'roughness' }).root;
    expect(roughness).toBeDefined();
    expect(Math.abs(roughness!.value * 1000 - 1.5)).toBeLessThan(0.05);
    const fast = calculateSystem({ ...project, pipes: [{ ...project.pipes[0], roughness: roughness!.value }] }).result;
    expect(Math.abs(fast!.head - 480)).toBeLessThan(5);
  });

  it('prüft den Anlagenanteil mit erweitertem Durchmesser aus Beispiel 12', () => {
    const project = exerciseProjects.find(({ id }) => id === 12)!.create();
    const enlarged = { ...project, flow: 2030 / 3600, pipes: [{ ...project.pipes[0], diameter: 0.45, roughness: 0.0002, frictionMode: 'auto' as const }] };
    const { result } = calculateSystem(enlarged);
    expect(result?.staticHead).toBe(18);
    expect(Math.abs(result!.head - 101)).toBeLessThan(0.5);
  });

  it('prüft beide Widerstandskoeffizienten aus Beispiel 13 und die vertauschte Länge', () => {
    const flow = 100 / 3600;
    const main = exerciseProjects.find(({ id }) => id === 6)!.create();
    const pipe = exercisePipe('Leitung A–B', 0.1, 50, 0.04);
    const a = calculateSystem({ ...main, flow, layout: 'closed-loop', pipes: [pipe], resistance: { mode: 'sections', points: [] } }).result;
    const exit = { id: 'Austritt', name: 'Austritt', kind: 'exit', enabled: true, count: 1, method: 'zeta', reference: 'pipe', value: 1, source: 'TU Graz PDF-S. 86' } as const;
    const loss = (length: number) => calculateSystem({ ...main, flow, pipes: [{ ...pipe, length, fittings: [exit] }], resistance: { mode: 'sections', points: [] } }).result!.lossHead / 100 ** 2;
    // The two printed coefficients have seven decimal places.
    expect(a!.lossHead / 100 ** 2).toBeCloseTo(0.0012751, 7);
    expect(loss(42.3)).toBeCloseTo(0.0011425, 7);
    expect(loss(43.2)).toBeCloseTo(0.00116545, 8);
  });

  it('gleicht Beispiel 16 mit den unterschiedlichen L₂-Werten aus Angabe und Lösung ab', () => {
    const published = exercise16();
    const { result } = solveParallel(published.main, published.branches, { head: 0, maximum: 100 });
    expect(result?.head).toBeCloseTo(0, 6);
    expect(result!.branches[0].flow).toBeGreaterThan(result!.branches[1].flow);
    expect(result!.branches[0].pipes[0].regime).toBe('turbulent');
    expect(result!.branches[1].pipes[0].regime).toBe('turbulent');
    expect(result!.branches[0].flow + result!.branches[1].flow).toBeCloseTo(result!.flow, 6);
    expect(balanceThrottle(published.main, published.branches, result!.flow)?.zeta).toBeCloseTo(46.5, 8);

    const solution = exercise16(200);
    const inferred = solveParallel(solution.main, solution.branches, { head: 0, maximum: 100 }).result;
    expect(inferred?.branches[0].pipes[0].velocity).toBeCloseTo(12.163, 3);
    expect(inferred?.branches[1].pipes[0].velocity).toBeCloseTo(9.616, 3);
    expect(balanceThrottle(solution.main, solution.branches, result!.flow)?.zeta).toBeCloseTo(36.9, 8);
    const warm = solution.branches.map((branch, index) => index === 0 ? { ...branch, pipes: [{ ...branch.pipes[0], frictionFactor: 0.015 }] } : branch);
    expect(balanceThrottle(solution.main, warm, result!.flow)?.zeta).toBeCloseTo(36.525, 8);
  });

  it('bilanziert den Nachtbetrieb aus Übung 16 in explizit umgekehrter Richtung', () => {
    const given = calculateSystem(exercise16Reverse()).result;
    const inferred = calculateSystem(exercise16Reverse(200)).result;
    expect(given?.head).toBeCloseTo(102.86442, 4);
    expect(inferred?.head).toBeCloseTo(102.375, 3);
    expect(solveLocal('power', { head: inferred!.head, density: 1000, flow: inferred!.flow }).value! / 0.7 / 1000).toBeCloseTo(4507.3, 0);
  });
});

describe('Umkehrrechnungen, Kurven und Eingabegrenzen', () => {
  const fixture = (id: number) => exerciseProjects.find((item) => item.id === id)!.create();

  it('erhält statische Höhe bei Q = 0 und negative H-Werte', () => {
    const project = { ...fixture(17), outlet: tank(-100) };
    const zero = curveValues(project, 0);
    expect(zero).toMatchObject({ head: -100, staticHead: -100, dynamicHead: 0 });
    const samples = sampleCurve(project, 0, 0.2);
    expect(samples).toHaveLength(61);
    expect(samples.at(-1)?.values?.dynamicHead).toBeCloseTo(264.5 * 0.2 ** 2, 11);
    expect(sampleCurve({ ...project, flow: 0.1 }, 0, 0.2)).toEqual(samples);
  });

  it('unterscheidet lineare Ruhe-/Laminarwerte von einer Parabel', () => {
    const project = fixture(18);
    const first = curveValues(project, 0.0001)!;
    const second = curveValues(project, 0.0002)!;
    expect(curveValues(project, 0)?.pipe).toBe(0);
    expect(second.pipe).toBeCloseTo(2 * first.pipe!, 10);
  });

  it('erkennt mehrdeutige und fehlende Lösungen einer tabellarischen Kurve', () => {
    const project = { ...fixture(1), resistance: { mode: 'table' as const, points: [{flow: 0, head: 0}, {flow: 0.01, head: 3}, {flow: 0.02, head: 0}] } };
    expect(solveInverse(project, { head: 1, minimum: 0, maximum: 0.02 }).message).toMatch(/Mehrere/);
    expect(solveInverse(project, { head: 4, minimum: 0, maximum: 0.02 }).root).toBeUndefined();
    const beyond = sampleCurve(project, 0, 0.03, 4);
    expect(beyond.at(-1)?.values).toBeUndefined();
  });

  it('weist unzulässige und numerisch nicht darstellbare Eingaben zurück', () => {
    const project = fixture(18);
    for (const flow of [undefined, NaN, Infinity, -1, Number.MAX_VALUE]) expect(calculateSystem({ ...project, flow }).result).toBeUndefined();
    for (const diameter of [0, -1, Number.MIN_VALUE]) expect(calculateSystem({ ...project, pipes: [{ ...project.pipes[0], diameter }] }).result).toBeUndefined();
    for (const viscosity of [0, -1]) expect(calculateSystem({ ...project, fluid: { ...project.fluid, viscosity } }).result).toBeUndefined();
    expect(calculateSystem({ ...project, fluid: { ...project.fluid, density: -1 } }).result).toBeUndefined();
    expect(solveLocal('density', { massFlow: 0, flow: 0 }).value).toBeUndefined();
  });

  it('rechnet alle Basisdimensionen sowie K und Druckbezug konsistent um', () => {
    for (const alternatives of [units.flow, units.length, units.pressure, units.dynamicViscosity, units.kinematicViscosity, units.massFlow, units.power]) {
      for (const unit of alternatives) expect(toSI(fromSI(1.25, unit), unit)).toBeCloseTo(1.25, 13);
    }
    const qSI = toSI(100, units.flow[0]);
    const kSI = toSI(0.0068, units.quadratic[0]);
    expect(solveLocal('coefficient', { head: 68, flow: qSI }).value).toBeCloseTo(kSI, 8);
    expect(absolutePressure(-20000, 'gauge', 100000)).toBe(80000);
    expect(pressureFromAbsolute(80000, 'gauge', 100000)).toBe(-20000);
    expect(solveLocal('kinematic', { dynamic: 0.001, density: 1000 }).value).toBe(1e-6);
    expect(solveLocal('dynamic', { kinematic: 1e-6, density: 1000 }).value).toBe(0.001);
  });
});
