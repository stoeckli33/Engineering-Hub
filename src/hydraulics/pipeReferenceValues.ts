import type { PipeSegment } from './model';
import { pipeDimensionCatalog } from './rffPipeData';
import { pipeRoughnessCatalog } from './ksbRoughnessData';

const dimensionsById = new Map(pipeDimensionCatalog.map((entry) => [entry.id, entry]));
const roughnessById = new Map<string, typeof pipeRoughnessCatalog[number]>(pipeRoughnessCatalog.map((entry) => [entry.id, entry]));

export function pipeDimensionRecord(pipe: PipeSegment) {
  return dimensionsById.get(pipe.dimension?.recordId ?? '');
}

export function pipeDimensionValues(pipe: PipeSegment) {
  const record = pipeDimensionRecord(pipe);
  const outerDiameter = pipe.dimension?.outerDiameter ?? (record ? record.outerDiameterMm / 1000 : undefined);
  const wall = pipe.dimension?.wall ?? (record ? record.wallMm / 1000 : undefined);
  const invalidGeometry = (outerDiameter !== undefined && (!Number.isFinite(outerDiameter) || outerDiameter <= 0))
    || (wall !== undefined && (!Number.isFinite(wall) || wall <= 0))
    || (outerDiameter !== undefined && wall !== undefined && 2 * wall >= outerDiameter);
  const calculated = !invalidGeometry && outerDiameter !== undefined && wall !== undefined ? outerDiameter - 2 * wall : undefined;
  const innerDiameter = pipe.dimension?.innerDiameter ?? calculated;
  const invalidInner = innerDiameter !== undefined && (!Number.isFinite(innerDiameter) || innerDiameter <= 0
    || (outerDiameter !== undefined && innerDiameter >= outerDiameter));
  return { outerDiameter, wall, innerDiameter: invalidGeometry || invalidInner ? undefined : innerDiameter, invalid: invalidGeometry || invalidInner };
}

export function effectivePipeDiameter(pipe: PipeSegment) {
  return pipe.dimension && pipe.dimension.mode !== 'direct' ? pipeDimensionValues(pipe).innerDiameter : pipe.diameter;
}

export function withPipeHydraulicValue(pipe: PipeSegment, property: 'diameter' | 'roughness', value: number): PipeSegment {
  if (property === 'diameter' && pipe.dimension && pipe.dimension.mode !== 'direct') {
    return { ...pipe, dimension: { ...pipe.dimension, innerDiameter: value } };
  }
  return { ...pipe, [property]: value };
}

export function pipeRoughnessRecord(pipe: PipeSegment) {
  return roughnessById.get(pipe.roughnessId ?? '');
}

export function effectivePipeRoughness(pipe: PipeSegment) {
  if (pipe.roughness !== undefined) return pipe.roughness;
  const reference = pipeRoughnessRecord(pipe);
  return reference ? reference.defaultMicrometres * 1e-6 : undefined;
}
