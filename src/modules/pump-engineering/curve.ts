import { calculateSystem } from './hydraulics';
import { isLumpedSuctionActive, type HydraulicProject } from './model';
import { effectivePipeDiameter } from '../../hydraulics/pipeReferenceValues';

export const curveSeries = {
  head: 'Anlagenkennlinie Hₐ', staticHead: 'Statische Förderhöhe', dynamicHead: 'Dynamische Förderhöhe',
  pipe: 'Rohrreibung', fittings: 'Einzelverluste', suction: 'Saugseitige Verluste', discharge: 'Druckseitige Verluste',
} as const;

export type CurveKey = keyof typeof curveSeries;

export function curveValues(project: HydraulicProject, flow: number) {
  const result = calculateSystem({ ...project, flow, target: 'head' }).result;
  if (!result) return undefined;

  const pipe = result.pipes.reduce((sum, section) => sum + section.pipeLossHead, 0);
  const fittings = result.pipes.reduce((sum, section) => sum + section.fittings.reduce((total, item) => total + item.lossHead, 0), 0);
  let suction = 0;
  let discharge = 0;
  for (const section of result.pipes) {
    const side = project.pipes.find(({ id }) => id === section.id)?.side;
    if (side === 'suction') suction += section.lossHead;
    if (side === 'discharge') discharge += section.lossHead;
  }
  suction = result.lumpedSuctionHead ?? suction;

  return { head: result.head, staticHead: result.staticHead, dynamicHead: result.dynamicHead,
    pipe: project.resistance.mode === 'sections' ? pipe : undefined,
    fittings: project.resistance.mode === 'sections' ? fittings : undefined,
    suction: project.resistance.mode === 'sections' ? suction : undefined,
    discharge: project.resistance.mode === 'sections' ? discharge : undefined };
}

export function displayedCurveRange(project: HydraulicProject, flows: readonly number[] = []): [number, number] {
  return flows.reduce<[number, number]>(([from, to], flow) => Number.isFinite(flow) && flow >= 0
    ? [Math.min(from, flow), Math.max(to, flow)] : [from, to], defaultCurveRange(project));
}

export function hasFixedLoss(project: HydraulicProject) {
  return project.resistance.mode === 'sections' && project.pipes.some((pipe) => (
    pipe.enabled && !(pipe.side === 'suction' && isLumpedSuctionActive(project.resistance))
    && pipe.fittings.some((fitting) => fitting.enabled && fitting.value !== 0
      && (fitting.method === 'pressure' || (fitting.method === 'head' && fitting.referenceFlow === undefined)))
  ));
}

export function defaultCurveRange(project: HydraulicProject): [number, number] {
  if (project.resistance.mode === 'table') {
    const flows = project.resistance.points.flatMap(({ flow }) => flow !== undefined && Number.isFinite(flow) && flow >= 0 ? [flow] : []);
    if (flows.length >= 2 && Math.min(...flows) < Math.max(...flows)) return [Math.min(...flows), Math.max(...flows)];
  }
  const diameters = project.pipes.filter(({ enabled }) => enabled).map(effectivePipeDiameter)
    .filter((diameter): diameter is number => diameter !== undefined && Number.isFinite(diameter) && diameter > 0);
  const maximum = diameters.length ? 4 * Math.PI * Math.min(...diameters) ** 2 / 4 : 100 / 3600;
  return [0, Number.isFinite(maximum) && maximum > 0 ? maximum : 100 / 3600];
}

export function sampleCurve(project: HydraulicProject, from: number, to: number, count = 61) {
  if (![from, to].every(Number.isFinite) || from < 0 || to <= from || hasFixedLoss(project) || !Number.isInteger(count) || count < 2) return [];
  const flows = Array.from({ length: count }, (_, index) => index === count - 1 ? to : from + (to - from) * (index / (count - 1)));
  for (const { flow } of project.resistance.mode === 'table' ? project.resistance.points : []) {
    if (flow !== undefined && flow > from && flow < to) flows.push(flow);
  }
  return [...new Set(flows)].sort((a, b) => a - b).map((flow) => ({ flow, values: curveValues(project, flow) }));
}
