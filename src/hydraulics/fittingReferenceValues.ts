import { circularArea } from './hydraulicPrimitives';
import { ksbComponentCatalog, ksbComponentSource, transitionRatios, type KsbComponent } from './ksbComponentData';
import { newId, type LossElement, type PipeSegment } from './model';
import { effectivePipeDiameter, pipeDimensionRecord } from './pipeReferenceValues';

const componentsById = new Map(ksbComponentCatalog.map((entry) => [entry.id, entry]));

export function ksbFittingRecord(fitting: LossElement) {
  return componentsById.get(fitting.catalogId ?? '');
}

export function pipeConnectionDn(pipe: PipeSegment) {
  return pipe.dimension?.mode === 'direct' ? undefined : pipeDimensionRecord(pipe)?.dn;
}

export function findAdjacentReferencePipe(pipe: PipeSegment, pipes: readonly PipeSegment[]) {
  const end = pipe.endNode.trim();
  const sameSide = (candidate: PipeSegment) => (candidate.side === 'suction') === (pipe.side === 'suction');
  const neighbours = end ? pipes.filter((candidate) => candidate.enabled && candidate.id !== pipe.id && candidate.startNode.trim() === end) : [];
  if (neighbours.length) return neighbours.length === 1 && sameSide(neighbours[0]) ? neighbours[0] : undefined;

  const ordered = pipes.filter((candidate) => candidate.enabled && sameSide(candidate));
  const position = ordered.findIndex(({ id }) => id === pipe.id);
  const next = position >= 0 ? ordered[position + 1] : undefined;
  return next && (!end || !next.startNode.trim()) ? next : undefined;
}

function transitionValue(entry: NonNullable<KsbComponent['transition']>, inletArea?: number, outletArea?: number) {
  if (inletArea === undefined || outletArea === undefined || !Number.isFinite(inletArea) || !Number.isFinite(outletArea)
    || inletArea <= 0 || outletArea <= 0 || (entry.direction === 'expansion' ? inletArea >= outletArea : inletArea <= outletArea)) return undefined;
  const ratio = Math.sqrt(Math.min(inletArea, outletArea) / Math.max(inletArea, outletArea));
  if (ratio < 0.5 - 1e-12 || ratio > 0.9 + 1e-12) return undefined;
  const upper = transitionRatios.findIndex((value) => value >= ratio - 1e-12);
  if (upper <= 0) return entry.values[0];
  const lower = upper - 1;
  const fraction = (ratio - transitionRatios[lower]) / (transitionRatios[upper] - transitionRatios[lower]);
  return entry.values[lower] + fraction * (entry.values[upper] - entry.values[lower]);
}

export function fittingReferenceRange(fitting: LossElement, pipe: PipeSegment, adjacentPipe?: PipeSegment) {
  const entry = ksbFittingRecord(fitting);
  if (!entry) return undefined;
  if (entry.byDn) {
    const dn = fitting.connectionDn ?? pipeConnectionDn(pipe);
    if (dn !== undefined) return entry.byDn[dn];
  }
  if (entry.transition) {
    const diameter = effectivePipeDiameter(pipe);
    const outletDiameter = adjacentPipe ? effectivePipeDiameter(adjacentPipe) : undefined;
    const pipeArea = diameter !== undefined && diameter > 0 ? circularArea(diameter) : undefined;
    const inletArea = fitting.reference === 'pipe' ? pipeArea : fitting.reference === 'diameter'
      ? (fitting.referenceSize !== undefined && fitting.referenceSize > 0 ? circularArea(fitting.referenceSize) : undefined) : fitting.referenceSize;
    const outletArea = fitting.outletArea ?? (outletDiameter !== undefined && outletDiameter > 0 ? circularArea(outletDiameter) : undefined);
    const value = transitionValue(entry.transition, inletArea, outletArea);
    return value === undefined ? undefined : { min: value, max: value };
  }
  return entry.range;
}

export function resolveReferenceFitting(fitting: LossElement, pipe: PipeSegment, adjacentPipe?: PipeSegment): LossElement {
  const entry = ksbFittingRecord(fitting);
  if (!entry || fitting.method !== 'zeta') return fitting;
  const range = fittingReferenceRange(fitting, pipe, adjacentPipe);
  const pipeDn = pipeConnectionDn(pipe);
  const needsConnectionSize = entry.byDn && pipeDn !== undefined && fitting.connectionDn !== undefined && fitting.connectionDn !== pipeDn && fitting.reference === 'pipe';
  return { ...fitting, value: fitting.value ?? range?.max, reference: needsConnectionSize ? 'diameter' : fitting.reference };
}

export function instantiateKsbFitting(entry: KsbComponent): LossElement {
  return { id: newId(), kind: entry.kind, name: entry.label, enabled: true, count: 1, method: 'zeta', reference: 'pipe',
    source: ksbComponentSource(entry), catalogId: entry.id, componentCategory: entry.category };
}

export function addSectionFitting(fittings: LossElement[], fitting: LossElement): LossElement[] {
  const existing = fitting.catalogId ? fittings.find((item) => item.catalogId === fitting.catalogId && item.enabled
    && item.name === fitting.name && item.method === fitting.method && item.source === fitting.source
    && item.reference === fitting.reference && item.referenceSize === undefined && item.connectionDn === undefined
    && item.outletArea === undefined && item.value === undefined && !item.manufacturer && !item.article && !item.notes
    && Number.isSafeInteger(item.count) && item.count! > 0 && item.count! < Number.MAX_SAFE_INTEGER) : undefined;
  return existing ? fittings.map((item) => item.id === existing.id ? { ...item, count: item.count! + 1 } : item) : [...fittings, fitting];
}
