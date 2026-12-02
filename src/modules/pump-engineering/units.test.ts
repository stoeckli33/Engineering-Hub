import { describe, expect, it } from 'vitest';
import { createExampleProject } from './project';
import { formatNumber, fromSI, parseDecimal, toSI, units } from './units';

describe('hydraulic units and initial project', () => {
  it('distinguishes missing, invalid, zero and signed decimal values', () => {
    expect(parseDecimal(' ')).toBeUndefined();
    expect(parseDecimal('1,2.3')).toBeNaN();
    expect(parseDecimal('0')).toBe(0);
    expect(parseDecimal('-0,8')).toBe(-0.8);
    expect(parseDecimal('1.002e-3')).toBe(0.001002);
  });

  it('preserves SI values across dimensional unit changes', () => {
    expect(toSI(3600, units.flow[0])).toBe(1);
    expect(fromSI(1, units.flow[2])).toBe(1000);
    expect(toSI(20, units.temperature[0])).toBe(293.15);
    expect(toSI(1, units.pressure[4])).toBe(9810);
    expect(toSI(1, units.quadratic[0])).toBe(12960000);
  });

  it('formats two decimal places with a point and keeps tiny nonzero values visible', () => {
    expect(formatNumber(1.224)).toBe('1.22');
    expect(formatNumber(2)).toBe('2.00');
    expect(formatNumber(-0)).toBe('0.00');
    expect(formatNumber(0.025)).toBe('2.50e-2');
    expect(formatNumber(0.000001002)).toBe('1.00e-6');
  });

  it('creates independent example projects', () => {
    const first = createExampleProject();
    const second = createExampleProject();
    first.fluid.density = 1000;
    first.pipes[0].diameter = 0.2;

    expect(second.fluid.density).toBe(998.2);
    expect(second.pipes[0].diameter).toBe(0.1);
    expect(first.pipes[0].id).not.toBe(second.pipes[0].id);
  });
});
