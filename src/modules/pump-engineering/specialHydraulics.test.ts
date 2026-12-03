import { describe, expect, it } from 'vitest';
import { curveValues } from './curve';
import { positionPipe } from './pipeOrder';
import { createExampleProject } from './project';
import { affinityParabola, findPumpOperatingPoints, fitPumpCurve, scaleFittedCurve } from './pumpCharacteristics';
import { affinity, eulerHead, headAtPressure, mixture, npsh, pressureAtHead, pumpPower, velocityTriangle, waterHammer } from './specialHydraulics';

describe('calculations on the integrated pump sections', () => {
  it('accounts for both efficiencies and the operating time', () => {
    const result = pumpPower(1000, 0.01, 10, 0.8, 0.9, 3600);
    expect(result?.hydraulic).toBeCloseTo(981);
    expect(result?.shaft).toBeCloseTo(1226.25);
    expect(result?.energy).toBeCloseTo(4_905_000);
    expect(pumpPower(1000, 0.01, 10, 0)).toBeUndefined();
  });

  it('scales the three pump quantities at a similar point', () => {
    expect(affinity(1000, 2000, 0.02, 4, 250)).toEqual({ flow: 0.04, head: 16, power: 2000 });
    expect(affinity(0, 2000, 0.02, 4)).toBeUndefined();
  });

  it('includes suction losses and the elevation relative to the flange', () => {
    const result = npsh(1000, 101_100, 3000, 0, -1, 0.5, 3);
    expect(result?.available).toBeCloseTo(8.5);
    expect(result?.margin).toBeCloseTo(5.5);
    expect(npsh(1000, 0, 3000, 0, -1, 0.5)).toBeUndefined();
  });

  it('converts between static pressure and total energy head', () => {
    const pressure = pressureAtHead(20, 1000, 2, 3, 100_000);
    expect(pressure?.dynamic).toBe(2000);
    expect(pressure?.relative).toBeCloseTo(64_770);
    expect(headAtPressure(pressure?.absolute, 1000, 2, 3)).toBeCloseTo(20);
  });

  it('derives the relative velocity and Euler head from both stations', () => {
    const inlet = velocityTriangle(100, 0.1, 0, 3);
    const outlet = velocityTriangle(100, 0.2, 6, 3);
    expect(outlet?.relative).toBe(5);
    expect(eulerHead(inlet, outlet)).toBeCloseTo(60 / 9.81);
  });

  it('converts between the volume and mass fractions of solids', () => {
    expect(mixture(1000, 2500, 0.2)).toEqual({ density: 1300, massFraction: 500 / 1300 });
    expect(mixture(1000, 2500, 1.01)).toBeUndefined();
  });

  it('calculates the signed pressure change and distinguishes slow closures', () => {
    expect(waterHammer(1000, 1000, 2, 100, 0.1)).toEqual({ change: 2_000_000, reflectionTime: 0.2, rapid: true });
    expect(waterHammer(1000, 1000, -2, 100, 1)).toMatchObject({ change: -2_000_000, rapid: false });
  });

  it('fits a quadratic through entered pump points and intersects the installed system', () => {
    const project = createExampleProject();
    const targetFlow = project.flow!;
    const targetHead = 12.5 * 2 ** 2 / (2 * 9.81);
    const read = (flow: number) => 2 * targetHead - targetHead * (flow / targetFlow) ** 2;
    const anchors = [0, targetFlow / 2, targetFlow * 1.2].map((flow) => ({ flow, head: read(flow) }));
    const { curve } = fitPumpCurve(anchors);
    expect(curve?.points[0].flow).toBe(0);
    expect(curve?.headAt(targetFlow)).toBeCloseTo(targetHead);
    const operating = findPumpOperatingPoints(project, curve!.anchors, curve!.headAt);
    expect(operating.points).toHaveLength(1);
    expect(operating.points?.[0].flow).toBeCloseTo(targetFlow, 8);
    expect(fitPumpCurve([anchors[0], anchors[0], anchors[1]]).curve).toBeUndefined();
  });

  it('compares the transformed curve with the system and draws the corresponding-point parabola', () => {
    const project = createExampleProject();
    const head = 12.5 * 2 ** 2 / (2 * 9.81);
    const rows = [0, 0.016, 0.025].map((flow) => ({ flow, head }));
    const { curve } = fitPumpCurve(rows);
    const scaled = scaleFittedCurve(curve!, 1000, 2000);
    expect(scaled?.headAt(0.05)).toBeCloseTo(4 * head);
    expect(findPumpOperatingPoints(project, scaled!.anchors, scaled!.headAt).points?.[0].flow).toBeCloseTo(2 * project.flow!, 8);
    expect(scaleFittedCurve(curve!, 0, 2000)).toBeUndefined();
    const parabola = affinityParabola({ flow: project.flow, head }, 2 * project.flow!);
    expect(parabola[0]).toEqual({ flow: 0, head: 0 });
    expect(parabola.at(-1)?.head).toBeCloseTo(4 * head);
  });

  it('moves a whole pipe before the pump and reallocates the modeled losses', () => {
    const current = createExampleProject();
    const pipe = current.pipes[0];
    const second = { ...pipe, id: 'second', length: 0 };
    const pipes = positionPipe([second, pipe], pipe.id, 'suction');
    expect(pipes.map(({ id, side }) => [id, side])).toEqual([[pipe.id, 'suction'], ['second', 'discharge']]);
    const before = curveValues({ ...current, pipes: [second, pipe] }, current.flow!);
    const after = curveValues({ ...current, pipes }, current.flow!);
    expect(after?.head).toBeCloseTo(before!.head);
    expect(after?.suction).toBeCloseTo(before!.discharge!);
    expect(positionPipe(pipes, pipe.id, 'discharge', 'second').map(({ side }) => side)).toEqual(['discharge', 'discharge']);
  });
});
