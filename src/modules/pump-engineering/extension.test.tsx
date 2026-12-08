import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CalculationStatus, CalculationTemplate, CalculationValues } from '../../components/CalculationTemplate';
import { BalancePreview, EulerPreview } from './CalculationPreview';
import { balanceSteps, rearrangedSteps } from './calculationSteps';
import { FittingSymbol } from './HydraulicSymbols';
import { headContributions, pressureStations, relativeHeights } from './hydraulicVisualData';
import { calculateSystem, circularArea, suctionLossAt } from './hydraulics';
import { calculateImpeller, trianglePlot } from './impeller';
import { InstallationVisual, PipeVisual } from './InstallationVisuals';
import { createPipe, type HydraulicProject, type LossElement, type PipeSegment } from './model';
import { calculateNpsh, type NpshInput } from './npshCalculation';
import { sampleNpshCurve } from './npshCurve';
import { createProject } from './project';
import { bestEfficiency, buildPumpCurve, curveContacts, findPumpOperatingPoints, flowDifference, parseCurveClipboard, pumpPointAt } from './pumpCharacteristics';
import { solvePumpPower } from './pumpPower';
import { gravity, toSI, units } from './units';

const project = (overrides: Partial<HydraulicProject> = {}): HydraulicProject => {
  const initial = createProject();
  return { ...initial, fluid: { ...initial.fluid, density: 1000 }, flow: 0.01,
    outlet: { kind: 'open-tank', elevation: 0, pressureReference: 'absolute' }, ...overrides };
};
const pipe = (overrides: Partial<PipeSegment> = {}): PipeSegment =>
  ({ ...createPipe(), id: 'pipe', length: 10, diameter: 0.1, frictionMode: 'manual', frictionFactor: 0.025, ...overrides });
const elbow: LossElement = {
  id: 'elbow', name: 'Prüfbogen', kind: 'elbow-90', enabled: true, count: 2, method: 'zeta', value: 1.1,
  reference: 'diameter', referenceSize: 0.08, source: 'Analytischer Prüffall',
};

describe('Bernoulli trace', () => {
  it('cancels all genuinely vanishing terms at two identical open surfaces', () => {
    const result = calculateSystem(project()).result!;
    const steps = balanceSteps(result);
    expect(steps.reasons).toHaveLength(4);
    expect(steps.substituted.filter(({ cancelled }) => cancelled)).toHaveLength(4);
    const markup = renderToStaticMarkup(<BalancePreview result={result} state="valid" />);
    expect(markup.match(/data-cancelled="true"/g)).toHaveLength(8);
    expect(markup).toContain('<mfrac>');
    expect(markup).toContain('0.00 m');
  });

  it('uses computed pressure, elevation, velocity and losses for distinct boundary states', () => {
    const current = project({
      inlet: { kind: 'pipe-section', pressureReference: 'absolute', pressure: 120_000, area: 0.01, elevation: 10 },
      outlet: { kind: 'pipe-section', pressureReference: 'absolute', pressure: 129_810, area: 0.005, elevation: 8 },
      pipes: [pipe()],
    });
    const result = calculateSystem(current).result!;
    expect(balanceSteps(result).reasons).toEqual([]);
    expect(result.geodeticHead).toBe(-2);
    expect(result.pressureHead).toBe(1);
    expect(result.velocityHead).toBeCloseTo((4 - 1) / (2 * gravity));
    expect(result.lossHead).toBeCloseTo(result.pipes[0].lossHead);
    const numeric = balanceSteps(result).substituted.map(({ text }) => text).join(' ');
    for (const value of ['8.00 m − 10.00 m', '129810.00 Pa − 120000.00 Pa', '(2.00 m/s)² − (1.00 m/s)²']) {
      expect(numeric).toContain(value);
    }
    const uphill = calculateSystem({ ...current, outlet: { ...current.outlet, elevation: 13, area: 0.01 } }).result!;
    expect(uphill.geodeticHead).toBe(3);
    expect(balanceSteps(uphill).reasons).toEqual(['Die Geschwindigkeitshöhen der beiden Bilanzgrenzen sind gleich.']);
  });

  it('keeps physical differences and omits cancellation when the balance is incomplete', () => {
    const initial = project();
    const result = calculateSystem({ ...initial, outlet: {
      kind: 'closed-tank', pressureReference: 'absolute', pressure: initial.fluid.atmosphericPressure! + 1e-7, elevation: 1e-7,
    } }).result!;
    expect(balanceSteps(result).formula.find(({ text }) => text.startsWith('(pₐ'))?.cancelled).toBeUndefined();
    expect(balanceSteps(result).formula.find(({ text }) => text.startsWith('(zₐ'))?.cancelled).toBeUndefined();
    expect(renderToStaticMarkup(<BalancePreview state="pending" />)).not.toContain('data-cancelled="true"');
  });

  it('uses the actual rearranged result for both pressures and total loss', () => {
    const current = project({ inlet: { kind: 'closed-tank', pressureReference: 'absolute', pressure: 100_000, elevation: 1 },
      outlet: { kind: 'closed-tank', pressureReference: 'absolute', pressure: 109_810, elevation: 3 }, pipes: [pipe()] });
    const head = calculateSystem(current).result!.head;
    for (const [target, expected] of [['inlet-pressure', 100_000], ['outlet-pressure', 109_810], ['loss', calculateSystem(current).result!.pressureLoss]] as const) {
      const result = calculateSystem({ ...current, target, specifiedHead: head }).result!;
      expect(rearrangedSteps(result).at(-1)?.value).toBeCloseTo(expected, 8);
      expect(rearrangedSteps(result).at(-1)?.value).toBe(result.targetValue);
    }
  });
});

describe('piecewise linear pump data', () => {
  const points = [{ flow: 0, head: 10 }, { flow: 0.01, head: 8, efficiency: 0.8, required: 2 }, { flow: 0.02, head: 7, required: 4 }];

  it('keeps blank rows distinct from missing optional data and accepts sorted extra points', () => {
    expect(buildPumpCurve([{}, {}, {}]).curve).toBeUndefined();
    const result = buildPumpCurve([points[2], {}, points[0], points[1]]);
    expect(result.curve?.points.map(({ flow }) => flow)).toEqual([0, 0.01, 0.02]);
    expect(pumpPointAt(result.curve!, 0.015)).toEqual({ flow: 0.015, head: 7.5, efficiency: undefined, required: 3, shaft: undefined });
    expect(pumpPointAt(result.curve!, -0.01)).toBeUndefined();
    expect(pumpPointAt(result.curve!, 0.03)).toBeUndefined();
    expect(buildPumpCurve(Array.from({ length: 51 }, (_, index) => ({ flow: index / 1000, head: 10 + Math.sin(index) }))).curve?.points).toHaveLength(51);
  });

  it('rejects duplicate flows, invalid values and partial rows', () => {
    for (const row of [{ flow: 0, head: 9 }, { flow: 0.03 }, { flow: -0.03, head: 9 },
      { flow: 0.03, head: Infinity }, { flow: 0.03, head: 5, efficiency: 1.1 },
      { flow: 0.03, head: 5, shaft: -1 }, { flow: 0.03, head: 5, required: -1 }]) {
      const result = buildPumpCurve([...points, row]);
      expect(result.issue).toMatchObject({ row: points.length });
      expect(result.curve).toBeUndefined();
    }
  });

  it('imports Excel rows in SI and preserves blank cells', () => {
    expect(parseCurveClipboard('Q\tH\tη\tNPSH\tP\n36\t8,25\t80\t\t2\n72\t7\t\t3,5\t'))
      .toEqual([{ flow: 0.01, head: 8.25, efficiency: 0.8, required: undefined, shaft: 2000 },
        { flow: 0.02, head: 7, efficiency: undefined, required: 3.5, shaft: undefined }]);
    expect(parseCurveClipboard('36;falsch')).toBeUndefined();
  });

  it('finds unique, missing, multiple and overlapping operating states within both domains', () => {
    const flat = (head: number) => buildPumpCurve([0, 0.01, 0.03].map((flow) => ({ flow, head }))).curve!;
    const system = (heads: readonly number[]) => project({
      layout: 'closed-loop',
      resistance: { mode: 'table', points: heads.map((head, index) => ({ flow: index / 100, head })) },
    });
    const unique = findPumpOperatingPoints(system([0, 4, 8, 12]), flat(6)).points!;
    expect(unique).toHaveLength(1);
    expect(unique[0].flow).toBeCloseTo(0.015, 8);
    expect(findPumpOperatingPoints(system([0, 4, 8, 12]), flat(14)).points).toEqual([]);
    expect(findPumpOperatingPoints({ ...project(), inlet: { ...project().inlet, elevation: undefined } }, flat(6)).points).toBeUndefined();
    const multiple = findPumpOperatingPoints(system([0, 10, 0, 10]), flat(5)).points!;
    expect(multiple.map(({ flow }) => Math.round(flow * 1000))).toEqual([5, 15, 25]);
    expect(findPumpOperatingPoints(system([5, 5, 10, 11]), flat(5)).overlap).toBe(true);
    expect(flowDifference(0.01, 0)).toEqual({ absolute: 0.01, relative: undefined });
    expect(flowDifference(0.015, 0.01).relative).toBeCloseTo(0.5);
  });

  it('recognizes a tangent and closely spaced crossings between scan positions', () => {
    const tangent = curveContacts([0, 1], (x) => (x - 0.536) ** 2);
    expect(tangent.roots).toHaveLength(1);
    expect(tangent.roots[0]).toBeCloseTo(0.536, 7);
    const close = curveContacts([0, 1], (x) => (x - 0.535) * (x - 0.539));
    expect(close.roots).toHaveLength(2);
    expect(close.roots[0]).toBeCloseTo(0.535, 5);
    expect(close.roots[1]).toBeCloseTo(0.539, 5);
  });

  it('marks a BEP only at a unique bracketed efficiency maximum', () => {
    const withEfficiencies = (...efficiency: (number | undefined)[]) => buildPumpCurve(points.map((point, index) =>
      ({ ...point, efficiency: efficiency[index] }))).curve!;
    expect(bestEfficiency(withEfficiencies())).toBeUndefined();
    expect(bestEfficiency(withEfficiencies(0.5, 0.8, 0.6))).toMatchObject({ isBep: true, point: { flow: 0.01, head: 8, efficiency: 0.8 } });
    expect(bestEfficiency(withEfficiencies(undefined, 0.8, undefined))).toMatchObject({ isBep: false });
    expect(bestEfficiency(withEfficiencies(0.5, 0.8, 0.8))).toMatchObject({ isBep: false });
    expect(bestEfficiency(withEfficiencies(0.5, 0.7, 0.8))).toMatchObject({ isBep: false });
  });
});

describe('pump power balance', () => {
  it('supports the four directions and converts flow and power through the shared units', () => {
    const flow = toSI(36, units.flow[0]);
    expect(toSI(10, units.flow[2])).toBe(flow);
    expect(solvePumpPower('hydraulic', { flow, head: 10, density: 1000 }).values?.hydraulic).toBeCloseTo(981);
    const shaft = solvePumpPower('shaft', { hydraulic: 981, efficiency: toSI(80, units.percent[0]) }).values?.shaft;
    expect(shaft).toBeCloseTo(1226.25);
    expect(solvePumpPower('efficiency', { hydraulic: 981, shaft }).values?.efficiency).toBeCloseTo(0.8);
    expect(solvePumpPower('loss', { hydraulic: 981, shaft }).values?.loss).toBeCloseTo(245.25);
  });

  it('does not infer the shaft power or divide at zero flow', () => {
    expect(solvePumpPower('shaft', { flow: 0, head: 10, density: 1000, efficiency: 0 })).toMatchObject({ state: 'pending', values: { hydraulic: 0 } });
    expect(solvePumpPower('efficiency', { hydraulic: 0, shaft: 0 }).state).toBe('pending');
    expect(solvePumpPower('efficiency', { hydraulic: 0, shaft: 220, efficiency: 0 }).values).toMatchObject({ efficiency: 0, loss: 220 });
  });

  it('rejects nonfinite or physically contradictory input', () => {
    expect(solvePumpPower('shaft', { hydraulic: 1, efficiency: 0 }).state).toBe('invalid');
    expect(solvePumpPower('loss', { hydraulic: 200, shaft: 100 }).state).toBe('invalid');
    expect(solvePumpPower('loss', { hydraulic: 200, shaft: 300, efficiency: 0.1 }).state).toBe('invalid');
    expect(solvePumpPower('hydraulic', { density: 0, head: 10, flow: 0.01 }).state).toBe('invalid');
    expect(solvePumpPower('hydraulic', { density: 1000, head: Infinity, flow: 0.01 }).state).toBe('invalid');
  });
});

const suction: NpshInput = { method: 'inlet', pressureReference: 'absolute', pressure: 101_100, atmosphere: 101_100,
  vapour: 3000, density: 1000, velocity: 0, inletHeight: 5, flangeHeight: 6, suctionLoss: 0.5, required: 3 };

describe('suction reserve', () => {
  it('uses absolute pressure for atmospheric, pressurized and vacuum tanks', () => {
    expect(calculateNpsh(suction).values?.available).toBeCloseTo(8.5);
    expect(calculateNpsh({ ...suction, pressureReference: 'gauge', pressure: 9810 }).values?.available).toBeCloseTo(9.5);
    const vacuum = calculateNpsh({ ...suction, pressureReference: 'gauge', pressure: -49_050 });
    expect(vacuum.values).toMatchObject({ absolute: 52_050, available: 3.5 });
    expect(calculateNpsh({ ...suction, pressure: 52_050 }).values?.available).toBe(vacuum.values?.available);
    expect(calculateNpsh({ ...suction, pressureReference: 'gauge', pressure: -200_000 }).state).toBe('invalid');
  });

  it('handles elevations on both sides of the surface and the influence of vapour pressure', () => {
    const below = calculateNpsh({ ...suction, flangeHeight: 4 }).values!;
    expect(below.available).toBeCloseTo(10.5);
    expect(below.maxHeight).toBeCloseTo(11.5);
    expect(calculateNpsh({ ...suction, flangeHeight: below.maxHeight }).values?.margin).toBeCloseTo(0);
    expect(calculateNpsh({ ...suction, flangeHeight: 4, vapour: 12_810 }).values?.available).toBeCloseTo(9.5);
    expect(calculateNpsh({ ...suction, method: 'flange', velocity: 2, suctionLoss: 100 }).values?.available).toBeCloseTo(10 + 4 / (2 * gravity));
  });

  it('reports positive, equal, negative and unknown margins separately', () => {
    expect(calculateNpsh(suction)).toMatchObject({ state: 'valid', values: { margin: 5.5 } });
    expect(calculateNpsh({ ...suction, required: 8.5 })).toMatchObject({ state: 'invalid', values: { margin: 0 } });
    expect(calculateNpsh({ ...suction, required: 9 })).toMatchObject({ state: 'invalid', values: { margin: -0.5 } });
    expect(calculateNpsh({ ...suction, required: undefined })).toMatchObject({ state: 'pending', values: { available: 8.5 } });
    expect(calculateNpsh({ ...suction, vapour: undefined }).values).toBeUndefined();
    expect(calculateNpsh({ ...suction, density: Number.MAX_VALUE }).state).toBe('invalid');
  });

  it('samples actual suction losses for each flow and excludes the discharge side', () => {
    const current = project({ pipes: [pipe({ side: 'suction' }), pipe({ length: 1200, id: 'discharge' })] });
    const low = suctionLossAt(current, 0.01)!;
    expect(low).toBeGreaterThan(0);
    expect(suctionLossAt(current, 0.02)).toBeCloseTo(low * 4);
    expect(suctionLossAt({ ...current, pipes: current.pipes.slice(0, 1) }, 0.02)).toBeCloseTo(low * 4);
    const dischargeOnly = { ...current, pipes: current.pipes.filter(({ side }) => side === 'discharge').map((section) => ({ ...section, side: 'suction' as const })) };
    expect(suctionLossAt({ ...current, resistance: { mode: 'sections', points: [], suctionPercent: 10 } }, 0.02))
      .toBeCloseTo(suctionLossAt(dischargeOnly, 0.02)! * 0.1);
    const manufacturer = [{ flow: 0, value: 7 }, { flow: 0.02, value: 9 }];
    const samples = sampleNpshCurve([0, 0.03], manufacturer, (flow) => ({ ...suction, suctionLoss: suctionLossAt(current, flow) }));
    expect(samples.points[0]).toMatchObject({ available: 9, required: 7 });
    expect(samples.points.at(-1)?.required).toBeUndefined();
    expect(samples.points.at(-1)?.available).toBeLessThan(9);
    expect(samples.intersections).toHaveLength(1);
    const single = sampleNpshCurve([0, 0.03], manufacturer.slice(1), (flow) => ({ ...suction, suctionLoss: suctionLossAt(current, flow) }));
    expect(single.points.filter(({ required }) => required !== undefined)).toHaveLength(1);
  });
});

describe('shared visual and presentation data', () => {
  it('updates pipe and fitting stations, uses known heights, and closes the energy balance', () => {
    const main = project({ flow: 0.02, pumpElevation: 2, outlet: { kind: 'open-tank', elevation: -1, pressureReference: 'absolute' },
      pipes: [pipe({ side: 'suction', startElevation: 0, fittings: [elbow] }), pipe({ id: 'discharge', endElevation: -1 })] });
    const result = calculateSystem(main).result!;
    const stages = headContributions(main, result);
    expect(stages[0].value).toBe(-1);
    expect(stages.at(-1)?.value).toBe(result.head);
    expect(stages.at(-2)?.end).toBeCloseTo(result.head, 12);
    const stations = pressureStations(main, result);
    expect(stations.find(({ short }) => short === 'P+')!.total - stations.find(({ short }) => short === 'P−')!.total).toBeCloseTo(result.head);
    expect(stations.find(({ short }) => short === '1e')).toMatchObject({ elevation: undefined, pressureHead: undefined, fittings: result.pipes[0].fittings[0].lossHead });
    expect(result.pipes[0].fittings[0]).toMatchObject({ referenceDiameter: 0.08, referenceArea: circularArea(0.08) });
    expect(result.pipes[0].fittings[0].velocity).toBeCloseTo(0.02 / circularArea(0.08));
    const modified = { ...main, pipes: [{ ...main.pipes[0], fittings: [] }, { ...main.pipes[1], enabled: false }] };
    const changed = calculateSystem(modified).result!;
    expect(changed.pipes).toHaveLength(1);
    expect(changed.pipes[0].fittings).toEqual([]);
    expect(pressureStations(modified, changed).length).toBeLessThan(stations.length);
    expect(changed.lossHead).toBeLessThan(result.lossHead);
    expect(renderToStaticMarkup(<InstallationVisual project={main} result={result} />)).toContain('72.00 m³/h');
    expect(renderToStaticMarkup(<PipeVisual pipe={main.pipes[0]} result={result.pipes[0]} />)).toContain('100.00 mm');
    expect(renderToStaticMarkup(<FittingSymbol kind="elbow-45" />)).not.toEqual(renderToStaticMarkup(<FittingSymbol kind="elbow-90" />));
    expect(relativeHeights([0, 2, -1, undefined], 0, 90)).toEqual([60, 0, 90, 45]);
    expect(pressureStations(project(), undefined)).toEqual([]);
  });

  it('draws vector lengths and angles at the same scale and cancels swirl-free entry', () => {
    const data = calculateImpeller(100, { diameter: 0.1, alpha: Math.PI / 2, meridional: 3 },
      { diameter: 0.2, alpha: Math.atan(3 / 6), meridional: 3 }, 'alpha');
    const inlet = data.inlet.triangle!;
    const outlet = data.outlet.triangle!;
    expect(inlet.tangential).toBe(0);
    expect(outlet.tangential).toBeCloseTo(6);
    expect(outlet.beta).toBeCloseTo(Math.atan(3 / 4));
    expect(data.head).toBeCloseTo(60 / gravity);
    const { origin, rim, tip, measure } = trianglePlot(outlet);
    expect(Math.hypot(rim.x - origin.x, rim.y - origin.y)).toBeCloseTo(outlet.rim * measure);
    expect(Math.hypot(tip.x - origin.x, tip.y - origin.y)).toBeCloseTo(outlet.absolute * measure);
    expect(Math.hypot(tip.x - rim.x, tip.y - rim.y)).toBeCloseTo(outlet.relative * measure);
    expect(renderToStaticMarkup(<EulerPreview inlet={inlet} outlet={outlet} head={data.head} />)).toContain('data-cancelled="true"');
    expect(calculateImpeller(100, {}, {}, 'components').head).toBeUndefined();
  });

  it('renders optional template areas and hides internal nonfinite values', () => {
    const markup = renderToStaticMarkup(<CalculationTemplate inputs={<input />} formulas={<p>Formeln</p>}
      results={<CalculationValues state="invalid" values={[{ label: 'Ergebnis', value: Infinity, primary: true }]} />}
      status={<CalculationStatus state="invalid">Eingabe prüfen</CalculationStatus>} onReset={() => {}} />);
    expect(markup).toContain('data-columns="true"');
    expect(markup).toContain('data-state="invalid"');
    expect(markup).toContain('Zurücksetzen');
    expect(markup).not.toMatch(/NaN|Infinity|undefined|calculation-diagrams/);
  });
});
