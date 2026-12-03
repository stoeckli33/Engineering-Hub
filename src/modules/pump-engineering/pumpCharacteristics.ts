import { hasFixedLoss } from './curve';
import { calculateSystem } from './hydraulics';
import { bisect } from './inverse';
import type { HydraulicProject } from './model';
import { finite } from './specialHydraulics';

export interface PumpPoint { flow: number; head: number }
export interface OperatingPoints { points?: PumpPoint[]; message?: string }
interface FittedCurve { anchors: PumpPoint[]; points: PumpPoint[]; headAt: (flow: number) => number }

export function fitPumpCurve(rows: readonly Partial<PumpPoint>[]): { curve?: FittedCurve; message?: string } {
  const anchors: PumpPoint[] = [];
  for (const [index, { flow, head }] of rows.entries()) {
    if (flow === undefined && head === undefined) continue;
    if (!finite(flow) || !finite(head) || flow < 0 || head < 0) return { message: `Punkt ${index + 1} benötigt einen nichtnegativen Volumenstrom und eine nichtnegative Förderhöhe.` };
    anchors.push({ flow, head });
  }
  anchors.sort((a, b) => a.flow - b.flow);
  if (anchors.length < 3 || anchors.length > 6 || anchors.some((point, index) => index > 0 && point.flow === anchors[index - 1].flow)) {
    return { message: 'Gib drei bis sechs Punkte mit verschiedenen Volumenströmen ein.' };
  }

  const start = anchors[0].flow;
  const end = anchors[anchors.length - 1].flow;
  const range = end - start;
  const data = anchors.map(({ flow, head }) => ({ x: (flow - start) / range, head }));
  const meanX = data.reduce((total, { x }) => total + x, 0) / data.length;
  const meanX2 = data.reduce((total, { x }) => total + x * x, 0) / data.length;
  const meanHead = data.reduce((total, { head }) => total + head / data.length, 0);
  const variance = data.reduce((total, { x }) => total + (x - meanX) ** 2, 0);
  const projection = data.reduce((total, { x }) => total + (x * x - meanX2) * (x - meanX), 0) / variance;
  // Remove the constant and linear parts from x² before fitting its coefficient.
  const residual = (x: number) => x * x - meanX2 - projection * (x - meanX);
  const quadratic = data.reduce((total, { x, head }) => total + residual(x) * (head - meanHead), 0)
    / data.reduce((total, { x }) => total + residual(x) ** 2, 0);
  const linear = data.reduce((total, { x, head }) => total + (x - meanX) * (head - meanHead), 0) / variance - quadratic * projection;
  const constant = meanHead - linear * meanX - quadratic * meanX2;
  const evaluate = (x: number) => constant + x * (linear + quadratic * x);
  const vertex = -linear / (2 * quadratic);
  const critical = [evaluate(0), evaluate(1), ...(vertex > 0 && vertex < 1 ? [evaluate(vertex)] : [])];
  const tolerance = Math.max(1, ...anchors.map(({ head }) => head)) * Number.EPSILON * 64;
  if (!critical.every((head) => finite(head) && head >= -tolerance)) return { message: 'Die quadratische Anpassung ergibt im Eingabebereich ungültige Förderhöhen. Prüfe die Stützpunkte.' };
  const headAt = (flow: number) => Math.max(0, evaluate((flow - start) / range));
  const points = Array.from({ length: 61 }, (_, index) => {
    const flow = index === 60 ? end : start + range * (index / 60);
    return { flow, head: headAt(flow) };
  });
  return { curve: { anchors, points, headAt } };
}

export function scaleFittedCurve(curve: FittedCurve, original: number | undefined, adjusted: number | undefined): FittedCurve | undefined {
  const points = scalePumpCurve(curve.points, original, adjusted);
  if (!points.length || original === undefined || adjusted === undefined) return;
  const ratio = adjusted / original;
  return { points, anchors: scalePumpCurve(curve.anchors, original, adjusted), headAt: (flow) => curve.headAt(flow / ratio) * ratio ** 2 };
}

export function affinityParabola(reference: Partial<PumpPoint>, scaledFlow?: number) {
  if (!finite(reference.flow) || reference.flow <= 0 || !finite(reference.head) || reference.head < 0) return [];
  const { flow: referenceFlow, head } = reference;
  const end = Math.max(referenceFlow, scaledFlow ?? 0);
  return Array.from({ length: 41 }, (_, index) => {
    const flow = end * (index / 40);
    return { flow, head: head * (flow / referenceFlow) ** 2 };
  }).filter(({ flow, head: value }) => finite(flow) && finite(value));
}

export function scalePumpCurve(points: readonly PumpPoint[], original: number | undefined, adjusted: number | undefined) {
  if (!finite(original) || !finite(adjusted) || original <= 0 || adjusted <= 0 || original === adjusted) return [];
  const ratio = adjusted / original;
  const scaled = points.map(({ flow, head }) => ({ flow: flow * ratio, head: head * ratio ** 2 }));
  return scaled.every(({ flow, head }, index) => finite(flow) && finite(head) && (index === 0 || flow > scaled[index - 1].flow)) ? scaled : [];
}

export function findPumpOperatingPoints(project: HydraulicProject, points: readonly PumpPoint[], fittedHead?: (flow: number) => number): OperatingPoints {
  if (hasFixedLoss(project) || project.target === 'inlet-pressure' || project.target === 'outlet-pressure') {
    return { message: 'Ein Betriebspunkt benötigt bekannte Drücke und ein strömungsabhängiges Widerstandsmodell.' };
  }
  const roots: PumpPoint[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const headAt = fittedHead ?? ((q: number) => a.head + (b.head - a.head) * (q - a.flow) / (b.flow - a.flow));
    const residual = (q: number) => {
      const system = calculateSystem({ ...project, flow: q, target: 'head' }).result;
      return system && system.head - headAt(q);
    };
    const flow = Array.from({ length: 17 }, (_, step) => step === 16 ? b.flow : a.flow + (b.flow - a.flow) * step / 16);
    if (project.resistance.mode === 'table') {
      for (const point of project.resistance.points) if (finite(point.flow) && point.flow > a.flow && point.flow < b.flow) flow.push(point.flow);
    }
    const samples = [...new Set(flow)].sort((left, right) => left - right).map((q) => ({ q, error: residual(q) }));
    for (const [index, sample] of samples.entries()) {
      if (!finite(sample.error)) continue;
      const next = samples[index + 1];
      if (Math.abs(sample.error) <= 1e-8 && finite(next?.error) && Math.abs(next.error) <= 1e-8) {
        return { message: 'Pumpen- und Anlagenkennlinie fallen in einem Bereich zusammen.' };
      }
      const root = Math.abs(sample.error) <= 1e-8 ? sample.q
        : next && finite(next.error) && Math.sign(sample.error) !== Math.sign(next.error) ? bisect(residual, sample.q, next.q, 1e-8)?.value : undefined;
      if (root !== undefined && roots.every((item) => Math.abs(item.flow - root) > 1e-9)) roots.push({ flow: root, head: headAt(root) });
    }
  }
  return roots.length ? { points: roots } : { message: 'Im gültigen Kennlinienbereich wurde kein Schnittpunkt gefunden.' };
}
