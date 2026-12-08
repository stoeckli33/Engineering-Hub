import { describe, expect, test } from 'vitest';
import { addSectionFitting, findAdjacentReferencePipe, instantiateKsbFitting, resolveReferenceFitting } from '../../hydraulics/fittingReferenceValues';
import { analyzePipe } from '../../hydraulics/hydraulics';
import { circularArea } from '../../hydraulics/hydraulicPrimitives';
import { ksbComponentCatalog } from '../../hydraulics/ksbComponentData';
import { pipeRoughnessCatalog } from '../../hydraulics/ksbRoughnessData';
import { createPipe, type PipeSegment } from '../../hydraulics/model';
import { effectivePipeDiameter, effectivePipeRoughness, pipeDimensionRecord, pipeDimensionValues, withPipeHydraulicValue } from '../../hydraulics/pipeReferenceValues';
import { parseHydraulicProject, serializeHydraulicProject } from '../../hydraulics/projectStorage';
import { createFitting, waterAt20C } from '../../hydraulics/referenceData';
import { pipeDimensionCatalog } from '../../hydraulics/rffPipeData';
import { pipeMaterialCatalog } from '../../hydraulics/rffMaterialData';
import { toSI, units } from '../../hydraulics/units';
import { createCalculationProject } from './project';
import { calculateSystem } from './hydraulics';
import { solveInverse } from './inverse';

const millimetre = units.length[1];
const nominal = (recordId: string): PipeSegment => ({ ...createPipe(), length: 12, diameter: 0.08, dimension: { recordId }, roughness: 0.00005 });
const ksb = (id: string) => instantiateKsbFitting(ksbComponentCatalog.find((entry) => entry.id === id)!);
const loss = (pipe: PipeSegment) => analyzePipe(pipe, 0.01, waterAt20C).result!;

describe('rff dimensions and KSB roughness', () => {
  test.each([
    ['din-dn-100-3', 100.8],
    ['iso-dn-100-3', 107.1],
    ['en-dn-100-3', 105.3],
    ['asme-dn-100-40', 102.26],
  ])('%s computes the actual inside diameter', (id, innerMm) => {
    expect(effectivePipeDiameter(nominal(id))).toBeCloseTo(toSI(innerMm, millimetre), 12);
  });

  test('uses the listed schedules and preserves unpaired nominal sizes and table gaps', () => {
    expect(pipeDimensionRecord(nominal('asme-dn-100-40s'))).toMatchObject({ standard: 'ASME B36.19', wallMm: 6.02 });
    expect(pipeDimensionRecord(nominal('asme-dn-100-80'))).toMatchObject({ standard: 'ASME B36.10', wallMm: 8.56 });
    expect(pipeDimensionRecord(nominal('asme-nps-2-1-2-40'))).toMatchObject({ dn: undefined, nps: '2 1/2', wallMm: 5.16 });
    expect(pipeDimensionRecord(nominal('iso-dn-65-3'))).toMatchObject({ dn: 65, nps: undefined, wallMm: 2.9 });
    expect(effectivePipeDiameter(nominal('iso-dn-100-2'))).toBeUndefined();
    expect(effectivePipeDiameter(nominal('asme-dn-100-20'))).toBeUndefined();
    expect(effectivePipeDiameter(nominal('asme-dn-65-40'))).toBeUndefined();
    expect(new Set(pipeDimensionCatalog.map(({ id }) => id)).size).toBe(pipeDimensionCatalog.length);
    expect(pipeDimensionCatalog.every(({ outerDiameterMm, wallMm }) => outerDiameterMm > 2 * wallMm && wallMm > 0)).toBe(true);
    expect(new Set(pipeMaterialCatalog.map(({ id }) => id)).size).toBe(pipeMaterialCatalog.length);
    expect(pipeMaterialCatalog.some(({ product, number }) => product === 'Formstück' && number === '1.4410')).toBe(true);
  });

  test('switches between direct, reference and overwritten diameters and rejects invalid geometry', () => {
    const pipe = nominal('iso-dn-100-3');
    const updated = { ...pipe, dimension: { ...pipe.dimension, outerDiameter: 0.12, wall: 0.01 } };
    expect(effectivePipeDiameter({ ...pipe, dimension: undefined })).toBe(0.08);
    expect(effectivePipeDiameter({ ...updated, dimension: { ...updated.dimension, mode: 'direct' } })).toBe(0.08);
    expect(effectivePipeDiameter(updated)).toBeCloseTo(0.1, 12);
    expect(effectivePipeDiameter({ ...updated, dimension: { ...updated.dimension, innerDiameter: 0.09 } })).toBe(0.09);
    for (const wall of [-0.01, 0.06, 0.1, Infinity, NaN]) {
      expect(pipeDimensionValues({ ...updated, dimension: { ...updated.dimension, wall } })).toMatchObject({ invalid: true, innerDiameter: undefined });
    }
    expect(effectivePipeDiameter(pipe)).toBeCloseTo(0.1071, 12);
    expect(loss(nominal('asme-dn-100-80')).velocity).toBeGreaterThan(loss(nominal('asme-dn-100-40')).velocity);
  });

  test('resolves each section’s upper roughness in SI and preserves zero and legacy overrides', () => {
    const pipe = { ...nominal('iso-dn-100-3'), roughness: undefined, roughnessId: 'steel-seamless-mill' };
    const oldPipe = { ...pipe, roughnessId: 'steel-rusted' };
    const upper = pipeRoughnessCatalog.find(({ id }) => id === pipe.roughnessId)!.maxMicrometres;
    expect(effectivePipeRoughness(pipe)).toBeCloseTo(upper / 1e6, 12);
    expect(effectivePipeRoughness(oldPipe)).toBeCloseTo(0.2 / 1000, 12);
    expect(effectivePipeRoughness({ ...pipe, roughness: 0 })).toBe(0);
    expect(effectivePipeRoughness({ ...pipe, roughnessId: undefined, roughness: 0.00005 })).toBe(0.00005);
    expect(loss(oldPipe).frictionFactor).toBeGreaterThan(loss(pipe).frictionFactor!);
    expect(loss(oldPipe).pipeLossHead).toBeGreaterThan(loss(pipe).pipeLossHead);
  });

  test('uses the current diameter mode when solving and applying an inverse result', () => {
    const pipe = { ...nominal('iso-dn-100-3'), elevationChange: 0 };
    const geometry = withPipeHydraulicValue(pipe, 'diameter', 0.102);
    const project = { ...createCalculationProject(), flow: 0.01, pipes: [pipe] };
    const head = calculateSystem({ ...project, pipes: [geometry] }).result?.head;
    const result = solveInverse(project, { pipeId: pipe.id, head, minimum: 0.09, maximum: 0.11 });
    expect(result.root?.value).toBeCloseTo(0.102, 8);
    expect(geometry.dimension).toMatchObject({ recordId: pipe.dimension?.recordId, innerDiameter: 0.102 });
  });
});

describe('KSB section components', () => {
  test('keeps every source range valid and applies the maximum for the appropriate valve DN', () => {
    const keys = ksbComponentCatalog.map(({ id }) => id);
    expect(new Set(keys).size).toBe(keys.length);
    for (const entry of ksbComponentCatalog) {
      for (const { min, max } of Object.values(entry.byDn ?? {})) {
        expect(min).toBeGreaterThanOrEqual(0);
        expect(max).toBeGreaterThanOrEqual(min);
      }
    }
    const fitting = ksb('ksb-slide-gate');
    expect(resolveReferenceFitting(fitting, nominal('iso-dn-100-3')).value).toBe(0.3);
    expect(resolveReferenceFitting(fitting, nominal('iso-dn-50-3')).value).toBe(0.45);
    expect(resolveReferenceFitting(fitting, { ...nominal('iso-dn-50-3'), dimension: undefined }).value).toBeUndefined();
    expect(resolveReferenceFitting({ ...fitting, connectionDn: 50 }, { ...nominal('iso-dn-100-3'), dimension: undefined }).value).toBe(0.45);
    const reducedConnection = resolveReferenceFitting({ ...fitting, connectionDn: 50 }, nominal('iso-dn-100-3'));
    expect(reducedConnection.reference).toBe('diameter');
    expect(reducedConnection.referenceSize).toBeUndefined();
    expect(resolveReferenceFitting({ ...fitting, value: 0.05 }, nominal('iso-dn-100-3')).value).toBe(0.05);
    expect(resolveReferenceFitting({ ...fitting, value: undefined }, nominal('iso-dn-100-3')).value).toBe(0.3);
  });

  test('evaluates geometry in the correct flow direction and uses unique adjacent outlet or a given area', () => {
    const inlet = { ...createPipe(), side: 'discharge', diameter: 0.06, startNode: 'a', endNode: 'b' } as PipeSegment;
    const outlet = { ...createPipe(), side: 'discharge', diameter: 0.10, startNode: 'b', endNode: 'c' } as PipeSegment;
    const fitting = ksb('ksb-expansion-abrupt');
    expect(findAdjacentReferencePipe(inlet, [inlet, outlet])).toBe(outlet);
    const implicit = { ...inlet, endNode: '' };
    expect(findAdjacentReferencePipe(implicit, [implicit, outlet])).toBe(outlet);
    expect(findAdjacentReferencePipe(inlet, [inlet, outlet, { ...outlet, id: 'branch' }])).toBeUndefined();
    expect(resolveReferenceFitting(fitting, inlet, outlet).value).toBeCloseTo(0.41, 12);
    const interpolated = { ...fitting, outletArea: circularArea(0.06 / 0.65) };
    expect(resolveReferenceFitting(interpolated, inlet).value).toBeCloseTo(0.335, 12);
    expect(resolveReferenceFitting(fitting, outlet, inlet).value).toBeUndefined();
    expect(resolveReferenceFitting(fitting, inlet, { ...outlet, diameter: 0.2 }).value).toBeUndefined();
    expect(resolveReferenceFitting(ksb('ksb-contraction-conical'), outlet, inlet).value).toBeCloseTo(0.1, 12);
  });

  test('doubles identical fittings, keeps edited instances separate and uses each local reference velocity', () => {
    const fitting = ksb('ksb-elbow-90-2-1');
    const pipe = nominal('iso-dn-100-3');
    const one = loss({ ...pipe, fittings: [fitting] });
    const fittings = addSectionFitting([fitting], ksb('ksb-elbow-90-2-1'));
    const two = loss({ ...pipe, fittings });
    expect(fittings).toHaveLength(1);
    expect(two.fittingLossHead).toBeCloseTo(2 * one.fittingLossHead, 12);
    expect(two.pipeLossHead).toBe(one.pipeLossHead);
    expect(addSectionFitting([{ ...fitting, value: 0.4 }], ksb('ksb-elbow-90-2-1'))).toHaveLength(2);
    const custom = { ...createFitting(), value: 2, reference: 'diameter' as const, referenceSize: 0.05 };
    const mixed = loss({ ...pipe, fittings: [fitting, custom] });
    expect(mixed.fittings[0].velocity).toBeLessThan(mixed.fittings[1].velocity);
    expect(mixed.fittingLossHead).toBeCloseTo(mixed.fittings[0].lossHead + mixed.fittings[1].lossHead, 12);
  });

  test('restores catalog links, material, local reference and manual custom data after serialization', () => {
    const fitting = { ...ksb('ksb-slide-gate'), value: 0.23, count: 2, connectionDn: 100 };
    const custom = { ...createFitting(), method: 'head' as const, value: 1.2, referenceFlow: 0.02, notes: 'Prüfpunkt',
      source: 'Datenblatt', manufacturer: 'Muster', article: 'V-5', componentCategory: 'valve' as const };
    const pipe = { ...nominal('asme-dn-100-40'), materialId: pipeMaterialCatalog[0].id, roughnessId: 'steel-cleaned', fittings: [fitting, custom] };
    const restored = parseHydraulicProject(serializeHydraulicProject({ ...createCalculationProject(), pipes: [pipe] }));
    expect(restored?.pipes[0]).toEqual(pipe);
    const calculated = loss(restored!.pipes[0]);
    expect(calculated.fittings[0].zeta).toBe(0.23);
    expect(calculated.fittings[1].lossHead).toBeCloseTo(0.3, 12);
  });
});
