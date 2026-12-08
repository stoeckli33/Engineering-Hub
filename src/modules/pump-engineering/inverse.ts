import { hasFixedLoss } from './curve';
import { withPipeHydraulicValue } from '../../hydraulics/pipeReferenceValues';
import { calculateSystem } from './hydraulics';
import type { HydraulicProject } from './model';

export interface Root {
  value: number;
  residual: number;
  iterations: number;
}

export function bisect(evaluate: (value: number) => number | undefined, lo: number, hi: number, tolerance: number): Root | undefined {
  let left = evaluate(lo);
  const right = evaluate(hi);
  if (left === undefined || right === undefined || !Number.isFinite(left) || !Number.isFinite(right)) return;
  if (Math.abs(left) <= tolerance) return { value: lo, residual: left, iterations: 0 };
  if (Math.abs(right) <= tolerance) return { value: hi, residual: right, iterations: 0 };
  if (Math.sign(left) === Math.sign(right)) return;

  for (let iterations = 1; iterations <= 70; iterations++) {
    const middle = lo + (hi - lo) / 2;
    const residual = evaluate(middle);
    if (residual === undefined || !Number.isFinite(residual)) return;
    if (Math.abs(residual) <= tolerance) return { value: middle, residual, iterations };
    if (Math.sign(left) === Math.sign(residual)) { lo = middle; left = residual; }
    else hi = middle;
  }
}

export function solveInverse(project: HydraulicProject, options: { head?: number; minimum?: number; maximum?: number; pipeId?: string; property?: 'diameter' | 'roughness' }) {
  const { head, minimum, maximum, pipeId, property = 'diameter' } = options;
  if (head === undefined || minimum === undefined || maximum === undefined) return { message: 'Gib die Zielhöhe und beide Suchgrenzen ein.' };
  if (![head, minimum, maximum].every(Number.isFinite) || minimum < 0 || maximum <= minimum || (pipeId && property === 'diameter' && minimum === 0)) {
    return { message: 'Ungültiger Suchbereich. Verwende endliche aufsteigende Grenzen und für den Durchmesser eine positive Untergrenze.' };
  }
  if (!pipeId && hasFixedLoss(project)) return { message: 'Für einen gesuchten Durchfluss ist ein strömungsabhängiges Verlustmodell nötig.' };
  if (pipeId && (project.resistance.mode !== 'sections' || !project.pipes.some(({ id, enabled, frictionMode }) => id === pipeId && enabled && (property !== 'roughness' || frictionMode === 'auto')))) {
    return { message: 'Wähle einen aktiven Rohrabschnitt im detaillierten Widerstandsmodell.' };
  }
  const evaluate = (value: number) => {
    const evaluated = pipeId ? { ...project, pipes: project.pipes.map((pipe) => pipe.id === pipeId ? withPipeHydraulicValue(pipe, property, value) : pipe) }
      : { ...project, flow: value };
    const result = calculateSystem({ ...evaluated, target: 'head' }).result;
    return result && result.head - head;
  };
  const tolerance = Math.max(1, Math.abs(head)) * 1e-9;
  const positions = Array.from({ length: 97 }, (_, i) => i === 96 ? maximum : minimum + (maximum - minimum) * i / 96);
  if (!pipeId && project.resistance.mode === 'table') {
    for (const { flow } of project.resistance.points) if (flow !== undefined && flow > minimum && flow < maximum) positions.push(flow);
  }
  const samples = [...new Set(positions)].sort((a, b) => a - b).map((value) => ({ value, residual: evaluate(value) }));
  const roots: Root[] = [];
  for (const [index, current] of samples.entries()) {
    if (current.residual === undefined) continue;
    const next = samples[index + 1];
    if (Math.abs(current.residual) <= tolerance) {
      if (next?.residual !== undefined && Math.abs(next.residual) <= tolerance) return { message: 'Im Suchbereich gibt es keine eindeutige Lösung. Mehrere Werte erfüllen die Zielhöhe.' };
      roots.push({ value: current.value, residual: current.residual, iterations: 0 });
    } else if (next?.residual !== undefined && Math.abs(next.residual) > tolerance && Math.sign(current.residual) !== Math.sign(next.residual)) {
      const root = bisect(evaluate, current.value, next.value, tolerance);
      if (root) roots.push(root);
    }
  }
  if (roots.length !== 1) return { message: roots.length > 1 ? 'Mehrere Lösungen im Suchbereich. Grenze den Bereich fachlich ein.' : 'Keine konvergierte Lösung im Suchbereich. Prüfe Modell, Eingaben und Zielhöhe.' };
  return { root: roots[0] };
}
