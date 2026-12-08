import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { calculateNpsh } from './npshCalculation';
import { resolveNpshInputs, restoreNpshLinks, type NpshContext } from './npshInputs';
import { NpshPanel } from './NpshPanel';
import { analyzePipe } from './hydraulics';
import { createPipe, type NpshSettings } from './model';
import { createProject } from './project';
import { parseHydraulicProject, serializeHydraulicProject } from './projectStorage';
import { waterPropertiesAt, waterSaturationRows, waterVapourPressure } from './waterSaturation';
import { gravity } from './units';

function context(): NpshContext {
  const project = createProject();
  const bend = { id: 'bend', kind: 'elbow-90' as const, name: 'Rohrbogen', enabled: true, count: 1,
    method: 'zeta' as const, value: 0.7, reference: 'pipe' as const, source: '' };
  return {
    project: { ...project, pumpElevation: 2, flow: 0.01, pipes: [
      { ...createPipe(), side: 'suction', length: 12, diameter: 0.09, roughness: 0.0001, fittings: [bend] },
      { ...createPipe(), side: 'discharge', length: 50, diameter: 0.1, roughness: 0.0001 },
    ] },
    sources: { soll: { flow: 0.01, head: 5 }, ist: { flow: 0.02, head: 6 }, bep: { flow: 0.025, head: 6 } },
    requiredCurve: [{ flow: 0.01, value: 1 }, { flow: 0.03, value: 3 }],
  };
}

describe('KSB water saturation pressure', () => {
  it('preserves the original absolute tabulated pressures and only interpolates within the table', () => {
    expect(waterSaturationRows).toHaveLength(164);
    for (const [temperature, pressure] of [[0, 611], [20, 2337], [40, 7375], [60, 19920], [80, 47360], [90, 70110], [374.2, 22560000]]) {
      expect(waterVapourPressure(temperature + 273.15)).toBeCloseTo(pressure, 6);
    }
    expect(waterVapourPressure(293.65)).toBeCloseTo(2411, 7);
    expect(waterVapourPressure(374.15)).toBeCloseTo(105050, 6);
    for (const temperature of [undefined, NaN, Infinity, 273, 650]) expect(waterVapourPressure(temperature)).toBeUndefined();
  });

  it('keeps density and the printed sparse viscosity references at their original rows', () => {
    expect(waterSaturationRows.every(({ density }) => Number.isFinite(density))).toBe(true);
    expect(waterSaturationRows.filter(({ kinematicViscosityMm2PerSecond }) => kinematicViscosityMm2PerSecond !== undefined)).toHaveLength(25);
    expect(waterSaturationRows[21].kinematicViscosityMm2PerSecond).toBeUndefined();
    expect(waterPropertiesAt(293.15)?.density).toBe(998.2);
    expect(waterPropertiesAt(293.15)?.kinematicViscosity).toBeCloseTo(1.004e-6, 12);
    expect(waterPropertiesAt(298.15)?.kinematicViscosity).toBeCloseTo((1.004 + 0.801) / 2 * 1e-6, 12);
    expect(waterPropertiesAt(647.35)?.density).toBeCloseTo(326);
    expect(waterPropertiesAt(648)).toBeUndefined();
  });

  it('uses the local temperature for pure water, while preserving supplied non-water values', () => {
    const data = context();
    expect(resolveNpshInputs(data, {}).input.vapour).toBeCloseTo(2337);
    expect(resolveNpshInputs(data, { overrides: { temperature: 333.15 } }).input.vapour).toBeCloseTo(19920);
    const suspension = { ...data, project: { ...data.project, fluid: { ...data.project.fluid, solidsFraction: 0.02 } } };
    expect(resolveNpshInputs(suspension, {}).input.vapour).toBeUndefined();
    expect(restoreNpshLinks(suspension, { overrides: { vapour: 5000 } }).overrides?.vapour).toBe(5000);
    const oil = { ...data, project: { ...data.project, fluid: { ...data.project.fluid, name: 'Öl', vaporPressure: 22 } } };
    expect(resolveNpshInputs(oil, {}).input.vapour).toBe(22);
    expect(resolveNpshInputs(data, { overrides: { vapour: 7000, temperature: 313.15 } }).input.vapour).toBe(7000);
  });
});

describe('NPSH input linking', () => {
  it('chooses Ist if available, falls back to Soll and re-evaluates suction losses at the chosen flow', () => {
    const data = context();
    const active = resolveNpshInputs(data, {});
    const design = resolveNpshInputs({ ...data, sources: {} }, {});
    const bep = resolveNpshInputs(data, { source: 'bep' });
    const manual = resolveNpshInputs(data, { source: 'manual', overrides: { flow: 0.015 } });
    expect(active.flow).toBe(0.02);
    expect(active.input.required).toBeCloseTo(2);
    expect(active.input.suctionLoss).toBeGreaterThan(design.input.suctionLoss!);
    expect(design.flow).toBe(0.01);
    expect(bep.flow).toBe(0.025);
    expect(bep.input.required).toBeCloseTo(2.5);
    expect(manual.flow).toBe(0.015);
    expect(manual.input.required).toBeCloseTo(1.5);
    expect(manual.input.suctionLoss).toBeCloseTo(active.atFlow?.(0.015).suctionLoss!);
  });

  it('keeps manual overrides local and restores available links including the manufacturer value', () => {
    const data = context();
    const settings: NpshSettings = { source: 'manual', overrides: {
      flow: 0.015, density: 850, temperature: 300, vapour: 5100, loss: 0.7, required: 4, npsh3: 3,
    } };
    const local = resolveNpshInputs(data, settings);
    expect(local.input).toMatchObject({ density: 850, vapour: 5100, suctionLoss: 0.7, required: 4 });
    expect(local.atFlow).toBeUndefined();
    expect(data.project.flow).toBe(0.01);
    expect(data.project.fluid.density).toBe(998.2);
    const restored = restoreNpshLinks(data, settings);
    expect(restored.overrides).toEqual({ npsh3: 3 });
    expect(resolveNpshInputs(data, restored).input.required).toBeCloseTo(2);
    const singleRestored = { ...settings, overrides: { ...settings.overrides } };
    delete singleRestored.overrides.density;
    expect(resolveNpshInputs(data, singleRestored).input).toMatchObject({ density: 998.2, vapour: 5100 });
  });

  it('uses each individual loss override once and switches to the percentage model and back', () => {
    const data = context();
    const detailed = resolveNpshInputs(data, {});
    const modified = resolveNpshInputs(data, { overrides: { pipeLoss: 0.07 } });
    expect(modified.input.suctionLoss).toBeCloseTo(0.07 + detailed.fallback.fittingLoss!);
    expect(modified.atFlow).toBeUndefined();
    const discharge = data.project.pipes[1];
    const lumpedContext = { ...data, project: { ...data.project, resistance: { ...data.project.resistance, suctionPercent: 20 } } };
    const lumped = resolveNpshInputs(lumpedContext, { overrides: { pipeLoss: 0.07 } });
    expect(lumped.input.suctionLoss).toBeCloseTo(analyzePipe(discharge, 0.02, data.project.fluid).result!.lossHead * 0.2);
    expect(lumped.atFlow?.(0.01).suctionLoss).toBeCloseTo(analyzePipe(discharge, 0.01, data.project.fluid).result!.lossHead * 0.2);
    expect(resolveNpshInputs(data, {}).input.suctionLoss).toBe(detailed.input.suctionLoss);
  });

  it('persists settings and an explicitly blank override when the project is reloaded', () => {
    const settings: NpshSettings = { method: 'flange', source: 'manual', pressureReference: 'gauge', overrides: {
      flow: 0.001, vapour: null, 'flangePressure-gauge': -19000, required: 3,
    } };
    const data = context();
    const project = parseHydraulicProject(serializeHydraulicProject({ ...data.project, npsh: settings, npshReferenceOffset: -0.3 }));
    expect(project?.npsh).toEqual(settings);
    expect(project?.npshReferenceOffset).toBe(-0.3);
    expect(resolveNpshInputs({ ...data, project: project! }, settings).input.vapour).toBeUndefined();
  });
});

describe('NPSH methods and display', () => {
  it('adds the datum correction once and counts the measured velocity head without subtracting suction losses again', () => {
    const data = context();
    const inlet = resolveNpshInputs(data, {}).input;
    expect(calculateNpsh({ ...inlet, referenceOffset: -0.25 }).values?.available)
      .toBeCloseTo(calculateNpsh(inlet).values!.available - 0.25);
    const flange = resolveNpshInputs(data, { method: 'flange', pressureReference: 'gauge', overrides: {
      'flangePressure-gauge': -22000, flangeVelocity: 2, loss: 80,
    } });
    const values = calculateNpsh({ ...flange.input, referenceOffset: -0.25 }).values!;
    expect(values.absolute).toBe(79325);
    expect(values.available).toBeCloseTo((79325 - 2337) / (998.2 * gravity) + 4 / (2 * gravity) - 0.25);
    expect(values.loss).toBe(0);
    expect(flange.atFlow).toBeUndefined();
  });

  it('shows an editable linked mask in both methods and the suction-stub result as a single point', () => {
    const data = context();
    const markup = (npsh?: NpshSettings) => renderToStaticMarkup(<NpshPanel {...data} project={{ ...data.project, npsh }}
      onSettingsChange={() => {}} range={[0, 0.03]} />);
    const inlet = markup();
    expect(inlet).toContain('data-visual="npshSuction"');
    expect(inlet).toContain('Dampfdruck pD, absolut');
    expect(inlet).toContain('KSB, S. 42, Tabelle 12');
    expect(inlet).toContain('Alle Werte aus Anlagenberechnung übernehmen');
    expect(inlet).toContain('data-linked="true"');
    expect(inlet).toContain('Automatisch · Ist-Betriebspunkt');
    expect(inlet).toContain('Gesamte saugseitige Verlusthöhe');
    expect(inlet).not.toContain('Ergänzungen und übernommene Werte');
    const flange = markup({ method: 'flange', overrides: { 'flangePressure-absolute': 65000 } });
    expect(flange).toContain('Statischer Saugstutzendruck pₛ');
    expect(flange).toContain('Gewählter Betriebspunkt');
    expect(flange).not.toContain('Gesamte saugseitige Verlusthöhe');
    expect(flange).not.toContain('NPSH vorhanden · Anlage');
  });
});
