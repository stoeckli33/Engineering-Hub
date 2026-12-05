import { calculateNpsh, type NpshInput } from './npshCalculation';
import { curveContacts, interpolateCurve, type CurvePoint } from './pumpCharacteristics';
import { finite } from './specialHydraulics';

export function sampleNpshCurve(range: readonly [number, number], manufacturer: readonly CurvePoint[], atFlow: (flow: number) => NpshInput) {
  const [from, to] = range;
  if (!finite(from) || !finite(to) || from < 0 || to <= from) return { points: [], intersections: [], overlap: false };
  const cache = new Map<number, number | undefined>();
  const availableAt = (flow: number) => {
    if (!cache.has(flow)) cache.set(flow, calculateNpsh(atFlow(flow)).values?.available);
    return cache.get(flow);
  };
  const requiredAt = (flow: number) => interpolateCurve(manufacturer, flow);
  const bounds = manufacturer.map(({ flow }) => flow).filter((flow) => flow >= from && flow <= to);
  const { roots, overlap } = manufacturer.length < 2 ? { roots: [], overlap: false }
    : curveContacts([...new Set([from, ...bounds, to])].sort((a, b) => a - b), (flow) => {
      const available = availableAt(flow);
      const required = requiredAt(flow);
      return available === undefined || required === undefined ? undefined : available - required;
    });
  const flows = [...new Set([
    ...Array.from({ length: 61 }, (_, index) => index === 60 ? to : from + (to - from) * (index / 60)),
    ...bounds, ...roots,
  ])].sort((a, b) => a - b);
  return {
    points: flows.map((flow) => ({ flow, available: availableAt(flow), required: requiredAt(flow) })),
    intersections: roots.flatMap((flow) => {
      const value = requiredAt(flow);
      return value === undefined ? [] : [{ flow, value }];
    }),
    overlap,
  };
}
