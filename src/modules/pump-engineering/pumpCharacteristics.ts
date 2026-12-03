import { hasFixedLoss } from './curve';
import { calculateSystem } from './hydraulics';
import { bisect } from './inverse';
import type { HydraulicProject } from './model';
import { finite } from './specialHydraulics';
import { parseDecimal } from './units';

export interface PumpPoint { flow: number; head: number }

export function scalePumpCurve(points: readonly PumpPoint[], original: number | undefined, adjusted: number | undefined) {
  if (!finite(original) || !finite(adjusted) || original <= 0 || adjusted <= 0 || original === adjusted) return [];
  const ratio = adjusted / original;
  const scaled = points.map(({ flow, head }) => ({ flow: flow * ratio, head: head * ratio ** 2 }));
  return scaled.every(({ flow, head }, index) => finite(flow) && finite(head) && (index === 0 || flow > scaled[index - 1].flow)) ? scaled : [];
}

export function parsePumpPoints(text: string) {
  if (!text.trim()) return { message: 'Gib mindestens zwei Kennlinienpunkte ein.' };
  const points: PumpPoint[] = [];
  for (const [index, line] of text.trim().split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const columns = line.trim().split(';');
    const [flow, head] = columns.map(parseDecimal);
    if (columns.length !== 2 || !finite(flow) || !finite(head) || flow < 0 || head < 0) {
      return { message: `Zeile ${index + 1}: Erwartet werden Q in m³/h und H in m als nichtnegative Zahlen, getrennt durch ein Semikolon.` };
    }
    points.push({ flow: flow / 3600, head });
  }
  points.sort((a, b) => a.flow - b.flow);
  if (points.length < 2 || points.some((point, index) => index > 0 && points[index - 1].flow === point.flow)) {
    return { message: 'Mindestens zwei unterschiedliche Volumenströme sind erforderlich.' };
  }
  return { points };
}

export function findPumpOperatingPoints(project: HydraulicProject, points: readonly PumpPoint[]) {
  if (hasFixedLoss(project) || project.target === 'inlet-pressure' || project.target === 'outlet-pressure') {
    return { message: 'Ein Betriebspunkt benötigt bekannte Drücke und ein strömungsabhängiges Widerstandsmodell.' };
  }
  const roots: PumpPoint[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const headAt = (q: number) => a.head + (b.head - a.head) * (q - a.flow) / (b.flow - a.flow);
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
