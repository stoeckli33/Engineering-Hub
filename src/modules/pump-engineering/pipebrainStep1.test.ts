import { describe, expect, it, vi } from 'vitest';
import { hasFixedLoss } from './curve';
import { darcyFrictionFactor, calculateSystem } from './hydraulics';
import { circularArea, cvPerKv } from './hydraulicPrimitives';
import { createPipe } from './model';
import { calculateNpsh } from './npshCalculation';
import { solveParallel } from './parallel';
import { createProject } from './project';
import { parseHydraulicProject, readHydraulicProject, writeHydraulicProject } from './projectStorage';
import { buildPumpCurve, combinePumpCurves, findPumpOperatingPoints, pumpGroupPoint, pumpPointAt, scaleCurve } from './pumpCharacteristics';
import { createFitting } from './referenceData';
import { pumpPower } from './specialHydraulics';

// Independent, synthetic inputs also evaluated with the supplied PIPEBRAIN engine.
function referenceProject() {
  const project = createProject();
  project.fluid = { ...project.fluid, density: 1000, viscosity: 0.001 };
  project.flow = 0.01;
  project.inlet = { kind: 'pipe-section', area: circularArea(0.1), pressureReference: 'gauge', pressure: 0, elevation: 2 };
  project.outlet = { ...project.inlet, pressure: 15000, elevation: 8 };
  project.pipes = [{
    ...createPipe(), length: 50, diameter: 0.1, roughness: 0.0001,
    fittings: [
      { ...createFitting(), method: 'zeta', count: 2, value: 0.5, source: 'Vergleichswert' },
      { ...createFitting('control-valve'), value: 25, source: 'Vergleichswert' },
      { ...createFitting('equipment'), value: 4000, referenceFlow: 0.005, source: 'Vergleichswert' },
    ],
  }];
  return project;
}

describe('PIPEBRAIN STEP 1', () => {
  it('reproduziert die Reibungskorrelationen und behält die vorhandene laminare Grenze', () => {
    expect(darcyFrictionFactor(100000, 0.001)).toBeCloseTo(0.022174535944515, 12);
    expect(darcyFrictionFactor(3000, 0.001, 'churchill')).toBeCloseTo(0.043691540569894, 12);
    expect(darcyFrictionFactor(100000, 0.001, 'haaland')).toBeCloseTo(0.021966214014077, 12);
    expect(darcyFrictionFactor(100000, 0.001, 'swamee-jain')).toBeCloseTo(0.022342412163952, 12);
    expect(darcyFrictionFactor(2200, 0.001)).toBeCloseTo(64 / 2200, 12);
    expect(darcyFrictionFactor(0, 0)).toBeNull();
  });

  it('bilanziert mehrere Verlustmethoden mit denselben Eingaben wie die Referenz', () => {
    const project = referenceProject();
    const analysis = calculateSystem(project);
    const result = analysis.result!;
    const pipe = result.pipes[0];
    expect(pipe.velocity).toBeCloseTo(1.27323954473516, 12);
    expect(pipe.reynolds).toBeCloseTo(127323.954473516, 7);
    expect(pipe.frictionFactor).toBeCloseTo(0.021708635461489, 12);
    expect(pipe.pipeLossHead * 9810).toBeCloseTo(8798.178560872, 7);
    expect(pipe.fittingLossHead * 9810).toBeCloseTo(224170.569469139, 7);
    expect(pipe.fittingZeta).toBeCloseTo(2 * pipe.fittingLossHead * 9.81 / pipe.velocity ** 2, 10);
    expect(result.head).toBeCloseTo(6 + (15000 + 232968.748030011) / 9810, 10);
    expect(result.staticHead).toBeCloseTo(6 + 15000 / 9810, 12);
    expect(result.dynamicHead).toBeCloseTo(pipe.lossHead, 12);
    expect(result.pressureLoss).toBeCloseTo(232968.748030011, 7);
    expect(pipe.fittings[1].trace.some(({ formula }) => formula.includes('K_v'))).toBe(true);
    expect(hasFixedLoss(project)).toBe(false);

    const power = pumpPower(1000, result.flow, result.head, 0.72, 0.9)!;
    expect(power.hydraulic - 3068.0864803001095).toBeCloseTo(0.201, 8);
    expect(power.shaft).toBeCloseTo(power.hydraulic / 0.72, 12);
    const npsh = calculateNpsh({ method: 'flange', pressureReference: 'absolute', pressure: 101325,
      density: 1000, vapour: 2339, velocity: pipe.velocity });
    expect(npsh.values?.available).toBeCloseTo(98986 / 9810 + pipe.velocity ** 2 / 19.62, 12);

    const curve = buildPumpCurve([{ flow: 0, head: 25 }, { flow: 0.01, head: 19 }, { flow: 0.02, head: 10 }]).curve!;
    expect(pumpPointAt(curve, 0.005)?.head).toBe(22);
    expect(findPumpOperatingPoints(project, curve).points?.[0]?.flow).toBeCloseTo(0.00740317764692, 8);
  });

  it('skaliert Kv und Cv gleich, nimmt bei Stillstand druckabhängige Verluste zurück und prüft die Referenz', () => {
    const project = referenceProject();
    const valve = project.pipes[0].fittings[1];
    const kv = calculateSystem(project).result!.pipes[0].fittings[1].pressureLoss;
    valve.method = 'cv';
    valve.value = 25 * cvPerKv;
    expect(calculateSystem(project).result!.pipes[0].fittings[1].pressureLoss).toBeCloseTo(kv, 10);
    expect(calculateSystem({ ...project, flow: 0 }).result?.lossHead).toBe(0);
    project.pipes[0].fittings[2].referenceFlow = 0;
    expect(calculateSystem(project).issues.some(({ fields }) => fields?.includes(`fitting.${project.pipes[0].fittings[2].id}.referenceFlow`))).toBe(true);
  });

  it('berechnet Borda–Carnot am kleineren Eintrittsquerschnitt', () => {
    const project = referenceProject();
    const expansion = { ...createFitting('expansion'), outletArea: circularArea(0.2) };
    project.pipes[0].fittings = [expansion];
    expect(calculateSystem(project).result!.pipes[0].fittings[0].zeta).toBeCloseTo(0.5625, 12);
    expansion.outletArea = circularArea(0.05);
    expect(calculateSystem(project).result).toBeUndefined();
  });

  it('reproduziert Crane, Hooper, Darby und die kleinere Bezugsfläche einer Verengung', () => {
    const project = referenceProject();
    const pipe = project.pipes[0];
    project.flow = 100000 * project.fluid.viscosity! * circularArea(pipe.diameter!) / (1000 * pipe.diameter!);
    const darby = { ...createFitting('elbow-darby'), nominalSizeInches: 2 };
    const contraction = { ...createFitting('contraction-crane'), outletArea: circularArea(0.05), coneAngle: Math.PI / 2 };
    pipe.fittings = [createFitting('elbow-crane'), createFitting('elbow-threaded'), darby, contraction];
    const fits = calculateSystem(project).result!.pipes[0].fittings;
    expect(fits[0].zeta).toBeCloseTo(14 / (-2 * Math.log10(0.0000457 / 0.37)) ** 2, 12);
    expect(fits[1].zeta).toBeCloseTo(0.4 * (1 + 0.0254 / 0.1) + 0.008, 12);
    expect(fits[2].zeta).toBeCloseTo(0.071 * (1 + 4.2 / 2 ** 0.3) + 0.008, 12);
    expect(fits[3].zeta).toBeCloseTo(0.5 * 0.75 * Math.sqrt(Math.sin(Math.PI / 4)) * 16, 12);
    expect(calculateSystem({ ...project, flow: 0 }).result?.lossHead).toBe(0);
    darby.nominalSizeInches = 0;
    expect(calculateSystem(project).issues.some(({ fields }) => fields?.includes(`fitting.${darby.id}.nominalSizeInches`))).toBe(true);
  });

  it('bilanziert einen Reynolds-abhängigen Einzelwiderstand auch in parallelen Strängen mit manuellem λ', () => {
    const project = referenceProject();
    project.pipes = [];
    const pipe = { ...createPipe(), length: 0, diameter: 0.1, frictionMode: 'manual' as const, frictionFactor: 0 };
    const branches = [
      { id: 'a', name: 'A', pipes: [{ ...pipe, fittings: [createFitting('check-lift')] }] },
      { id: 'b', name: 'B', pipes: [{ ...pipe, fittings: [{ ...createFitting(), value: 10 }] }] },
    ];
    const result = solveParallel(project, branches, { flow: 0.0005 }).result!;
    expect(result.branches[0].head).toBeCloseTo(result.branches[1].head, 9);
    expect(result.branches[0].flow + result.branches[1].flow).toBeCloseTo(0.0005, 10);
  });

  it('schaltet zwei Kennlinien im gemeinsamen Bereich zusammen und verwendet die Anlagenkennlinie', () => {
    const a = buildPumpCurve([{ flow: 0, head: 30 }, { flow: 0.01, head: 20 }, { flow: 0.02, head: 10 }]).curve!;
    const b = buildPumpCurve([{ flow: 0, head: 24 }, { flow: 0.01, head: 16 }, { flow: 0.02, head: 8 }]).curve!;
    const series = combinePumpCurves(a, b, 'series').curve!;
    const parallel = combinePumpCurves(a, b, 'parallel').curve!;
    expect(pumpPointAt(series, 0.01)?.head).toBeCloseTo(36, 12);
    expect(pumpPointAt(parallel, 0.024)?.head).toBeCloseTo(16, 12);
    expect(pumpPointAt(parallel, 0.06)).toBeUndefined();
    expect(combinePumpCurves(a, { ...b, series: { ...b.series, head: [{ flow: 0, value: 25 }, { flow: 0.01, value: 30 }] } }, 'parallel').message).toBeTruthy();
    const disjoint = buildPumpCurve([{ flow: 0, head: 9 }, { flow: 0.01, head: 7 }, { flow: 0.02, head: 5 }]).curve!;
    expect(combinePumpCurves(a, disjoint, 'parallel').message).toContain('keinen gemeinsamen');

    const project = referenceProject();
    const operating = findPumpOperatingPoints(project, series).points;
    expect(operating).toHaveLength(1);
    const { flow, head } = operating![0];
    expect(calculateSystem({ ...project, flow }).result?.head).toBeCloseTo(head, 6);
    const scaled = scaleCurve(a, 1000, 1200)!;
    expect(pumpPointAt(scaled, 0.006)?.head).toBeCloseTo(36, 12);
  });

  it('lädt bestehende Projektdaten und speichert Kennlinien und Stränge mit stabilen IDs', () => {
    const project = referenceProject();
    expect(parseHydraulicProject(JSON.stringify(project))?.pipes[0].id).toBe(project.pipes[0].id);
    project.pumpSetup = { primary: { id: 'pumpe-a', curve: [{ id: 'punkt-a', values: { flow: 0.01, head: 8 } }] }, speeds: { reference: 1400 }, useCombined: true };
    project.pipes[0].fittings.push({ ...createFitting('elbow-darby'), nominalSizeInches: 4 }, { ...createFitting('contraction-crane'), outletArea: 0.003 });
    project.parallelSetup = { separate: false, driver: 'flow', branches: [{ id: 'zweig-b', name: 'B', pipes: [createPipe()] }] };
    const saved = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key), setItem: (key: string, value: string) => saved.set(key, value) });
    try {
      writeHydraulicProject(project);
      expect(readHydraulicProject()).toEqual(project);
      expect(parseHydraulicProject(JSON.stringify({ version: 50, project }))).toBeUndefined();
      expect(parseHydraulicProject(JSON.stringify({ ...project, pipes: [{ ...project.pipes[0], fittings: null }] }))).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('berechnet Wellenleistung und Gesamtwirkungsgrad mit dem Teilvolumenstrom jeder Pumpe', () => {
    const first = buildPumpCurve([{ flow: 0, head: 30 }, { flow: 0.01, head: 20, efficiency: 0.8, shaft: 2500 }, { flow: 0.02, head: 10 }]).curve!;
    const second = buildPumpCurve([{ flow: 0, head: 30 }, { flow: 0.005, head: 20, efficiency: 0.5, shaft: 2000 }, { flow: 0.01, head: 10 }]).curve!;
    const point = pumpGroupPoint({ flow: 0.015, head: 20 }, first, second, 'parallel');
    expect(point.efficiency).toBeCloseTo(0.3 / (0.2 / 0.8 + 0.1 / 0.5), 12);
    expect(point.shaft).toBe(4500);
    expect(point.required).toBeUndefined();
  });
});
