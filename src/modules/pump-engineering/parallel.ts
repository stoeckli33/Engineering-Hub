import { hasFixedLoss } from './curve';
import { effectivePipeElevationChange } from '../../hydraulics/elevation';
import { calculateSystem } from './hydraulics';
import { bisect } from './inverse';
import { solveLocal } from './localHydraulics';
import type { HydraulicProject, ParallelBranch, PipeSegment } from './model';
export type { ParallelBranch } from './model';

const reference = { kind: 'open-tank', elevation: 0, pressureReference: 'gauge' } as const;
const sections = { mode: 'sections' as const, points: [] };

function branchProject(project: HydraulicProject, branch: ParallelBranch): HydraulicProject {
  return { ...project, elevation: undefined, inlet: reference, outlet: branch.outlet ?? reference, layout: branch.outlet ? 'open-path' : 'closed-loop', target: 'head', pipes: branch.pipes, resistance: sections };
}

function isQuadratic(pipes: PipeSegment[]) {
  return pipes.every((pipe) => !pipe.enabled || (pipe.frictionMode === 'manual' && pipe.fittings.every((item) =>
    !item.enabled || !['hooper', 'darby'].includes(item.method) || item.laminarCoefficient === 0)));
}

export function solveParallel(project: HydraulicProject, branches: readonly ParallelBranch[], drive: { flow: number } | { head: number; maximum: number }) {
  if (branches.length < 2 || branches.some(({ outlet }) => Boolean(outlet) !== Boolean(branches[0].outlet))) {
    return { message: 'Für das Netz werden mindestens zwei Zweige mit gleichartiger Bilanzgrenze benötigt.' };
  }
  const separateOutlets = Boolean(branches[0].outlet);
  if (!separateOutlets) {
    const branchRises = branches.flatMap(({ pipes }) => {
      const rises = pipes.filter(({ enabled }) => enabled).map(effectivePipeElevationChange);
      return rises.length && rises.every((rise) => rise !== undefined && Number.isFinite(rise))
        ? [rises.reduce<number>((sum, rise) => sum + rise!, 0)] : [];
    });
    if (branchRises.some((rise) => Math.abs(rise - branchRises[0]) > 1e-8)) {
      return { message: 'Parallele Zweige zwischen gemeinsamen Knoten müssen dieselbe Höhendifferenz haben.' };
    }
  }
  const trunk: HydraulicProject = { ...project, target: 'head', resistance: project.resistance.mode === 'sections' ? project.resistance : sections,
    ...(separateOutlets ? { layout: 'closed-loop', inlet: reference, outlet: reference, elevation: undefined } as const : {}) };
  const models = branches.map((branch) => branchProject(project, branch));
  if ([trunk, ...models].some(hasFixedLoss)) return { message: 'Parallele Zweige benötigen strömungsabhängige Verluste.' };
  const max = 'flow' in drive ? drive.flow : drive.maximum;
  if (!Number.isFinite(max) || max < 0 || ('head' in drive && (!Number.isFinite(drive.head) || max === 0))) return { message: 'Gib eine gültige Antriebsgrösse und einen nichtnegativen Volumenstrom ein.' };
  const probe = max || 0.001;
  const initial = models.map((model) => calculateSystem({ ...model, flow: 0 }).result);
  const bounds = models.map((model) => calculateSystem({ ...model, flow: probe }).result);
  const invalidIndex = initial.findIndex((zero, index) => !zero || !bounds[index] || !(bounds[index]!.head > zero.head));
  if (invalidIndex >= 0) return { message: `Zweig ${branches[invalidIndex].name} benötigt gültige Randbedingungen und einen steigenden hydraulischen Widerstand.` };
  const floors = initial.map((result) => result!.head);
  const floor = Math.min(...floors);

  function atFlow(flow: number) {
    const common = calculateSystem({ ...trunk, flow });
    const base = separateOutlets ? calculateSystem({ ...project, target: 'head', layout: 'open-path', elevation: undefined, flow, outlet: reference, pipes: [], resistance: sections }).result : undefined;
    if (!common.result || (separateOutlets && !base)) return;
    const branchHeads = models.map((model) => calculateSystem({ ...model, flow }).result?.head);
    if (branchHeads.some((head) => head === undefined)) return;
    const regimes = models.map((model) => isQuadratic(model.pipes));
    const atJunction = (junction: number, index: number) => {
      if (junction <= floors[index] || flow === 0) return 0;
      if (junction >= branchHeads[index]!) return flow;
      if (regimes[index]) return flow * Math.sqrt((junction - floors[index]) / (branchHeads[index]! - floors[index]));
      return bisect((q) => {
        const h = calculateSystem({ ...models[index], flow: q }).result?.head;
        return h === undefined ? undefined : h - junction;
      }, 0, flow, Math.max(1e-12, Math.abs(junction) * 1e-10))?.value;
    };
    const massResidual = (junction: number) => {
      const flows = models.map((_, index) => atJunction(junction, index));
      if (flows.some((value) => value === undefined)) return;
      return flows.reduce((sum: number, value) => sum + value!, 0) - flow;
    };
    const balance = flow === 0 ? { value: floor, iterations: 0, residual: 0 }
      : bisect(massResidual, floor, Math.min(...branchHeads as number[]), Math.max(1e-11, flow * 1e-8));
    if (!balance) return;
    const results = models.map((model, index) => {
      const q = atJunction(balance.value, index);
      return q === undefined ? undefined : calculateSystem({ ...model, flow: q }).result;
    });
    if (results.some((result) => !result)) return;
    return { flow, head: common.result.head + (base?.head ?? 0) + balance.value,
      common: common.result, junctionHead: balance.value, branches: results.map((result) => result!), massResidual: balance.residual, iterations: balance.iterations };
  }

  if ('flow' in drive) {
    const result = atFlow(drive.flow);
    return result ? { result } : { message: 'Das Teilstrommodell konnte keine gültige Energie- und Kontinuitätsbilanz bestimmen.' };
  }
  const root = bisect((flow) => {
    const point = atFlow(flow);
    return point && point.head - drive.head;
  }, 0, drive.maximum, 1e-7);
  const result = root && atFlow(root.value);
  return result ? { result, driveIterations: root.iterations } : { message: 'Im gewählten Bereich wurde kein konvergierter Volumenstrom zur vorgegebenen Förderhöhe gefunden.' };
}

export function balanceThrottle(project: HydraulicProject, branches: readonly ParallelBranch[], totalFlow: number) {
  if (branches.length !== 2 || totalFlow <= 0 || !Number.isFinite(totalFlow)) return;
  const flow = totalFlow / 2;
  const results = branches.map((branch) => calculateSystem({ ...branchProject(project, branch), flow }).result);
  if (!results[0] || !results[1]) return;
  const index = results[0].head <= results[1].head ? 0 : 1;
  const velocity = results[index]?.pipes[0]?.velocity;
  const head = Math.abs(results[0].head - results[1].head);
  const zeta = solveLocal('zeta', { head, velocity }).value;
  return zeta === undefined ? undefined : { branch: branches[index].name, flow, head, velocity, zeta };
}
