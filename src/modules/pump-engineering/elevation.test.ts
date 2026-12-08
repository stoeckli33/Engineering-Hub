import { describe, expect, it, vi } from 'vitest';
import { automaticElevationDefaults, effectivePipeElevationChange, resolveGeodeticElevation } from '../../hydraulics/elevation';
import { readProjectLibrary, writeProjectLibrary } from '../../hydraulics/projectLibrary';
import { curveValues } from './curve';
import { calculateSystem, suctionLossAt } from './hydraulics';
import { createLocalProjectStore } from './localProjectStore';
import { createPipe, type HydraulicProject, type PipeSegment } from './model';
import { createCalculationProject, createExampleProject, recoverCalculation } from './project';
import { parseHydraulicProject, serializeHydraulicProject } from './projectStorage';
import { templates } from './anlagenauslegung/diagramEditing';

function pipe(id: string, elevationChange?: number, properties: Partial<PipeSegment> = {}): PipeSegment {
  return { ...createPipe(), id, name: id, elevationChange, diameter: 0.1, length: 20, frictionMode: 'manual', frictionFactor: 0.025, ...properties };
}

function project(pipes: PipeSegment[], overrides: Partial<HydraulicProject> = {}): HydraulicProject {
  return { ...createCalculationProject(), flow: 0.01, pipes, ...overrides };
}

describe('Geodätische Förderhöhe', () => {
  it.each([0, 3, -3])('uses a signed pipe rise of %s m independently of losses', (rise) => {
    const horizontal = calculateSystem(project([pipe('Druck', 0)])).result!;
    const result = calculateSystem(project([pipe('Druck', rise)])).result!;
    expect(result.geodeticHead).toBe(rise);
    expect(result.lossHead).toBe(horizontal.lossHead);
    expect(result.head - horizontal.head).toBeCloseTo(rise);
  });

  it('accounts once for offsets, changes of direction and the suction flange', () => {
    const current = project([pipe('Saugung', 4, { side: 'suction' }), pipe('Druck', -3), pipe('Anstieg', 8)], {
      elevation: { ...automaticElevationDefaults, inletOffset: -1, pumpOffset: 0.5, outletOffset: 2 },
    });
    const resolved = resolveGeodeticElevation(current);
    expect(resolved).toMatchObject({ head: 10.5, inletElevation: 0, outletElevation: 10.5, suctionFlangeElevation: 3 });
    expect(resolved.pipeElevations.get('Druck')).toEqual({ start: 3.5, end: 0.5 });
    expect(curveValues(current, 0)?.staticHead).toBe(10.5);
    const manual = { ...current, pumpElevation: 3, elevation: { ...current.elevation!, mode: 'manual' as const, manualHead: 12 } };
    expect(calculateSystem(manual).result?.geodeticHead).toBe(12);
    expect(resolveGeodeticElevation(manual).suctionFlangeElevation).toBe(3);
    expect(resolveGeodeticElevation({ ...manual, pumpElevation: undefined }).suctionFlangeElevation).toBeUndefined();
    expect(calculateSystem(current).result?.geodeticHead).toBe(10.5);
  });

  it('resolves a common end-node height once and rejects unequal branch rises', () => {
    const parallel = project([
      pipe('A-M', 1, { startNode: 'A', endNode: 'M' }), pipe('M-B', 3, { startNode: 'M', endNode: 'B' }),
      pipe('A-B', 4, { startNode: 'A', endNode: 'B' }),
    ]);
    expect(resolveGeodeticElevation(parallel)).toMatchObject({ head: 4, issues: [] });
    expect(calculateSystem(parallel).issues.some(({ message }) => message.includes('Teilströme'))).toBe(true);
    const conflicting = { ...parallel, pipes: parallel.pipes.map((section) => section.id === 'A-B' ? { ...section, elevationChange: 5 } : section) };
    expect(calculateSystem(conflicting).issues.some(({ message }) => message.includes('Widersprüchliche Knoten'))).toBe(true);
    expect(calculateSystem(conflicting).result).toBeUndefined();
  });

  it('rejects missing or impossible section rises and enforces a closed cycle', () => {
    expect(calculateSystem(project([pipe('offen')])).result).toBeUndefined();
    expect(calculateSystem(project([pipe('unmöglich', 21)])).result).toBeUndefined();
    expect(calculateSystem(project([pipe('ungueltig', Number.POSITIVE_INFINITY)])).result).toBeUndefined();
    const closed = project([pipe('Anstieg', 3), pipe('Gefälle', -3)], { layout: 'closed-loop' });
    expect(calculateSystem(closed).result?.geodeticHead).toBe(0);
    const invalid = { ...closed, pipes: [closed.pipes[0], pipe('Gefälle', -2)] };
    expect(calculateSystem(invalid).result).toBeUndefined();
  });

  it('detects incompatible measured heights for one shared node', () => {
    const first = pipe('A-B', 2, { startNode: 'A', endNode: 'B', startElevation: 0, endElevation: 2 });
    const second = pipe('B-C', undefined, { startNode: 'B', endNode: 'C', startElevation: 3, endElevation: 4 });
    expect(effectivePipeElevationChange(second)).toBe(1);
    expect(calculateSystem(project([first, second])).result).toBeUndefined();
  });
});

describe('Pauschales Saugwiderstandsmodell', () => {
  it('replaces and restores the detailed model throughout the main and NPSH curves', () => {
    const detail = project([pipe('Saugung', 0, { side: 'suction', length: 100 }), pipe('Druck', 0)]);
    const total = calculateSystem(detail).result!.lossHead;
    const lumped = { ...detail, resistance: { ...detail.resistance, suctionPercentEnabled: true, suctionPercent: 30 } };
    const result = calculateSystem(lumped).result!;
    expect(result.pipes.map(({ id }) => id)).toEqual(['Druck']);
    expect(result.lumpedSuctionHead).toBeCloseTo(result.pipes[0].lossHead * 0.3);
    expect(result.lossHead).toBeCloseTo(result.pipes[0].lossHead * 1.3);
    expect(suctionLossAt(lumped, 0.01)).toBeCloseTo(result.lumpedSuctionHead!);
    expect(curveValues(lumped, 0.02)?.suction).toBeCloseTo(result.lumpedSuctionHead! * 4);
    const restored = { ...lumped, resistance: { ...lumped.resistance, suctionPercentEnabled: false } };
    expect(calculateSystem(restored).result?.lossHead).toBe(total);
    expect(calculateSystem({ ...lumped, resistance: { ...lumped.resistance, suctionPercent: undefined } }).result).toBeUndefined();
  });
});

describe('Lokale Projektdaten', () => {
  it('round-trips geometry, order, fitting selections and local NPSH overrides', () => {
    const saved = project([pipe('Saugung', 0, { side: 'suction', startNode: 'Behälter', endNode: 'Stutzen' })], {
      elevation: { ...automaticElevationDefaults, mode: 'manual', manualHead: 7 },
      npsh: { method: 'flange', overrides: { area: 0.01, density: null, loss: 0 } },
    });
    expect(parseHydraulicProject(serializeHydraulicProject(saved))).toEqual(JSON.parse(serializeHydraulicProject(saved)).project);
    const legacy = createExampleProject();
    expect(parseHydraulicProject(serializeHydraulicProject(legacy))?.pipes[0].diameter).toBe(0.1);
  });

  it('preserves existing drawing data and saves the workspaces independently', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key), setItem: (key: string, value: string) => values.set(key, value) });
    try {
      const original = templates[0].create();
      expect(writeProjectLibrary({ activeId: 'drawing', entries: [{ id: 'drawing', project: original }] })).toBe(true);
      const calculation = createLocalProjectStore('test-calculation', createExampleProject, recoverCalculation);
      const drawing = createLocalProjectStore('test-design', createExampleProject, (project) => project.diagram ? project : undefined);
      const snapshot = readProjectLibrary('test-calculation')!.entries[0].project;
      expect(snapshot.diagram).toBeUndefined();
      expect(calculateSystem(snapshot).result?.head).toBe(calculateSystem(original).result?.head);
      calculation.setProject({ ...snapshot, flow: 0.03 });
      drawing.setProject({ ...original, name: 'Zeichnung bearbeitet' });
      expect(readProjectLibrary('test-design')?.entries[0].project).toMatchObject({ flow: original.flow, name: 'Zeichnung bearbeitet' });
      expect(readProjectLibrary('test-design')?.entries[0].project.diagram).toEqual(JSON.parse(JSON.stringify(original.diagram)));
      expect(readProjectLibrary('test-calculation')?.entries[0].project).toMatchObject({ flow: 0.03, name: original.name });
      expect(readProjectLibrary()?.entries[0].project.name).toBe(original.name);
    } finally { vi.unstubAllGlobals(); }
  });
});
