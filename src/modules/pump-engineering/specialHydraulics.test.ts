import { describe, expect, it } from 'vitest';
import { createExampleProject } from './project';
import { findPumpOperatingPoints, parsePumpPoints, scalePumpCurve } from './pumpCharacteristics';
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

  it('finds an analytical operating point within the supplied curve range', () => {
    const project = createExampleProject();
    const head = 12.5 * 2 ** 2 / (2 * 9.81);
    const parsed = parsePumpPoints(`0;${head}\n90;${head}`);
    const points = parsed.points && findPumpOperatingPoints(project, parsed.points).points;
    expect(points).toHaveLength(1);
    expect(points?.[0].flow).toBeCloseTo(project.flow ?? 0, 8);
    expect(points?.[0].head).toBeCloseTo(head);
    expect(parsePumpPoints('0;3\n0;2').points).toBeUndefined();
  });

  it('finds the new operating point on a scaled pump curve', () => {
    const project = createExampleProject();
    const head = 12.5 * 2 ** 2 / (2 * 9.81);
    const points = [{ flow: 0, head }, { flow: 0.025, head }];
    const scaled = scalePumpCurve(points, 1000, 2000);
    expect(scaled[1]).toEqual({ flow: 0.05, head: 4 * head });
    expect(findPumpOperatingPoints(project, scaled).points?.[0].flow).toBeCloseTo(2 * project.flow!, 8);
    expect(scalePumpCurve(points, 0, 2000)).toEqual([]);
  });
});
