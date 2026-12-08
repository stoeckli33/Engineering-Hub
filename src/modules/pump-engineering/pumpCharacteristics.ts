import { hasFixedLoss } from './curve';
import { calculateSystem } from './hydraulics';
import { bisect } from './inverse';
import type { HydraulicProject, PumpPoint } from './model';
import { finite } from './specialHydraulics';
import { parseDecimal } from './units';

export type { PumpPoint } from './model';

export type CurveValue = Exclude<keyof PumpPoint, 'flow'>;
export interface CurvePoint { flow: number; value: number }
export interface PumpCurveData {
  points: PumpPoint[];
  series: Record<CurveValue, CurvePoint[]>;
}

export interface OperatingPoints {
  points?: PumpPoint[];
  message?: string;
  overlap?: boolean;
}

export interface CurveIssue {
  row: number;
  fields: readonly (keyof PumpPoint)[];
}

const fields = ['head', 'efficiency', 'required', 'shaft'] as const;

function makeCurve(points: PumpPoint[]): PumpCurveData {
  const series = { head: [], efficiency: [], required: [], shaft: [] } as Record<CurveValue, CurvePoint[]>;
  for (const point of points) {
    for (const key of fields) {
      const value = point[key];
      if (value !== undefined) series[key].push({ flow: point.flow, value });
    }
  }
  return { points, series };
}

export function buildPumpCurve(rows: readonly Partial<PumpPoint>[]): { curve?: PumpCurveData; message?: string; issue?: CurveIssue } {
  const points: PumpPoint[] = [];
  const flows = new Set<number>();
  for (const [index, row] of rows.entries()) {
    if ([row.flow, ...fields.map((key) => row[key])].every((value) => value === undefined)) continue;
    const { flow, head, efficiency, required, shaft } = row;
    const error = (message: string, ...fields: (keyof PumpPoint)[]) => ({ message, issue: { row: index, fields } });
    if (!finite(flow) || !finite(flow * 3600) || flow < 0) {
      return error('Gib in Zeile ' + (index + 1) + ' einen gültigen, nichtnegativen Volumenstrom Q ein.', 'flow');
    }
    if (!finite(head) || head < 0) {
      return error('Gib in Zeile ' + (index + 1) + ' eine gültige, nichtnegative Förderhöhe H ein.', 'head');
    }
    if (flows.has(flow)) return error('Der Volumenstrom in Zeile ' + (index + 1) + ' kommt mehrfach vor.', 'flow');
    if (efficiency !== undefined && (!finite(efficiency) || efficiency < 0 || efficiency > 1)) {
      return error('Der Wirkungsgrad in Zeile ' + (index + 1) + ' muss zwischen 0 und 100 % liegen.', 'efficiency');
    }
    const invalidFields = (['required', 'shaft'] as const).filter((key) => {
      const value = row[key];
      return value !== undefined && (!finite(value) || value < 0);
    });
    if (invalidFields.length) {
      return error('NPSH erforderlich und Wellenleistung müssen in Zeile ' + (index + 1) + ' endlich und nichtnegativ sein.', ...invalidFields);
    }
    flows.add(flow);
    points.push({ flow, head, efficiency, required, shaft });
  }
  if (points.length < 3) return { message: 'Für die optionale Pumpenkennlinie sind mindestens drei Q-H-Stützpunkte nötig.' };
  return { curve: makeCurve(points.sort((left, right) => left.flow - right.flow)) };
}

export function interpolateCurve(points: readonly CurvePoint[], flow: number) {
  if (!points.length || !finite(flow) || flow < points[0].flow || flow > points[points.length - 1].flow) return undefined;
  let low = 0;
  let high = points.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (points[mid].flow < flow) low = mid + 1;
    else high = mid;
  }
  const b = points[low];
  if (b.flow === flow) return b.value;
  const a = points[low - 1];
  const fraction = (flow - a.flow) / (b.flow - a.flow);
  return a.value + fraction * (b.value - a.value);
}

export function pumpPointAt(curve: PumpCurveData, flow: number): PumpPoint | undefined {
  const head = interpolateCurve(curve.series.head, flow);
  if (head === undefined) return undefined;
  return { flow, head, efficiency: interpolateCurve(curve.series.efficiency, flow),
    required: interpolateCurve(curve.series.required, flow), shaft: interpolateCurve(curve.series.shaft, flow) };
}

function sharedKnots(a: readonly CurvePoint[], b: readonly CurvePoint[]) {
  const from = Math.max(a[0].flow, b[0].flow);
  const to = Math.min(a[a.length - 1].flow, b[b.length - 1].flow);
  return [...new Set([...a, ...b].map(({ flow }) => flow).filter((flow) => flow >= from && flow <= to))].sort((left, right) => left - right);
}

function inversePumpHead(curve: PumpCurveData) {
  const points = curve.series.head;
  if (points.some((point, index) => index > 0 && point.value >= points[index - 1].value)) return;
  return points.map(({ flow, value }) => ({ flow: value, value: flow })).reverse();
}

export function combinePumpCurves(first: PumpCurveData, second: PumpCurveData, connection: 'series' | 'parallel') {
  const a = connection === 'series' ? first.series.head : inversePumpHead(first);
  const b = connection === 'series' ? second.series.head : inversePumpHead(second);
  if (!a || !b) return { message: 'Für die Parallelschaltung müssen beide Kennlinien streng fallend sein.' };

  const knots = sharedKnots(a, b);
  if (knots.length < 2) return { message: 'Die beiden Pumpenkennlinien haben keinen gemeinsamen nutzbaren Arbeitsbereich.' };
  const points = knots.map((position) => {
    const sum = interpolateCurve(a, position)! + interpolateCurve(b, position)!;
    return connection === 'series' ? { flow: position, head: sum } : { flow: sum, head: position };
  }).sort((left, right) => left.flow - right.flow);
  if (points.some((point, index) => !finite(point.flow * 3600) || !finite(point.head) || (index > 0 && point.flow <= points[index - 1].flow))) {
    return { message: 'Die gemeinsame Kennlinie liegt ausserhalb des berechenbaren Zahlenbereichs.' };
  }
  return { curve: makeCurve(points) };
}

export function pumpGroupPoint(point: PumpPoint, first: PumpCurveData, second: PumpCurveData, connection: 'series' | 'parallel') {
  const pumps = [first, second].map((curve) => {
    if (connection === 'series') return pumpPointAt(curve, point.flow);
    const inverse = inversePumpHead(curve);
    const flow = inverse && interpolateCurve(inverse, point.head);
    return flow === undefined ? undefined : pumpPointAt(curve, flow);
  });
  const [a, b] = pumps;
  if (!a || !b) return point;
  const powerA = a.flow * a.head;
  const powerB = b.flow * b.head;
  const shaftEstimate = a.efficiency && b.efficiency ? powerA / a.efficiency + powerB / b.efficiency : undefined;
  const efficiency = shaftEstimate && finite(shaftEstimate) ? (powerA + powerB) / shaftEstimate : undefined;
  const shaft = a.shaft !== undefined && b.shaft !== undefined ? a.shaft + b.shaft : undefined;
  return { ...point, efficiency, shaft: finite(shaft) ? shaft : undefined };
}

export function bestEfficiency(curve: PumpCurveData | undefined) {
  const measured = curve?.series.efficiency;
  if (!curve || !measured?.length) return undefined;
  const best = measured.reduce((maximum, point) => point.value > maximum.value ? point : maximum);
  const index = measured.indexOf(best);
  const isBep = best.value > 0 && index > 0 && index < measured.length - 1
    && measured.every((point) => point === best || point.value < best.value);
  return { point: pumpPointAt(curve, best.flow)!, isBep };
}

export function scaleCurve(curve: PumpCurveData, original: number | undefined, adjusted: number | undefined) {
  if (!finite(original) || !finite(adjusted) || original <= 0 || adjusted <= 0 || original === adjusted) return undefined;
  const ratio = adjusted / original;
  const points = curve.points.map(({ flow, head }) => ({ flow: flow * ratio, head: head * ratio ** 2 }));
  return points.every(({ flow, head }, index) => finite(flow) && finite(head) && (index === 0 || flow > points[index - 1].flow)) ? makeCurve(points) : undefined;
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

export function parseCurveClipboard(text: string, factors: readonly number[] = [1 / 3600, 1, 0.01, 1, 1000]): Partial<PumpPoint>[] | undefined {
  if (factors.length !== 5 || factors.some((factor) => !Number.isFinite(factor) || factor <= 0)) return undefined;
  const lines = text.replace(/\r/g, '').split('\n').filter((line) => line.trim());
  if (!lines.length) return undefined;
  if (/^(?:q\b|volumenstrom\b|förderstrom\b)/i.test(lines[0].trim())) lines.shift();
  const rows: Partial<PumpPoint>[] = [];
  for (const line of lines) {
    const columns = line.split(line.includes('\t') ? '\t' : ';');
    if (columns.length < 2 || columns.length > 5) return undefined;
    const parsed = columns.map((column) => parseDecimal(column));
    if (parsed.some((value, index) => value === undefined && columns[index].trim() !== '')) return undefined;
    const [flow, head, efficiency, required, shaft] = parsed.map((value, index) => value === undefined ? undefined : value * factors[index]);
    if (!finite(flow) || !finite(head) || [efficiency, required, shaft].some((value) => value !== undefined && !finite(value))) return undefined;
    rows.push({ flow, head, efficiency, required, shaft });
  }
  return rows.length ? rows : undefined;
}

const headTolerance = 1e-8;

export function curveContacts(knots: readonly number[], residual: (flow: number) => number | undefined) {
  const roots: number[] = [];
  let overlap = false;
  if (!knots.length) return { roots, overlap };
  const duplicateTolerance = (knots[knots.length - 1] - knots[0]) * 1e-8;
  const append = (q: number) => {
    if (!roots.some((root) => Math.abs(q - root) <= duplicateTolerance)) roots.push(q);
  };
  const samples = knots.flatMap((start, index) => {
    const end = knots[index + 1];
    return end === undefined ? [start] : Array.from({ length: 16 }, (_, step) => start + (end - start) * (step / 16));
  }).map((flow) => ({ flow, error: residual(flow) }));

  for (const [index, { flow, error }] of samples.entries()) {
    if (!finite(error)) continue;
    const next = samples[index + 1];
    const previous = samples[index - 1];
    const close = Math.abs(error) <= headTolerance;
    if (close) {
      const leftClose = finite(previous?.error) && Math.abs(previous.error) <= headTolerance;
      const rightClose = finite(next?.error) && Math.abs(next.error) <= headTolerance;
      if (leftClose || rightClose) overlap = true;
      else append(flow);
    } else if (finite(next?.error) && Math.abs(next.error) > headTolerance && Math.sign(next.error) !== Math.sign(error)) {
      const root = bisect(residual, flow, next.flow, headTolerance);
      if (root) append(root.value);
    } else if (finite(previous?.error) && finite(next?.error)
      && Math.sign(previous.error) === Math.sign(error) && Math.sign(next.error) === Math.sign(error)
      && Math.abs(error) <= Math.min(Math.abs(previous.error), Math.abs(next.error))
      && Math.abs(error) < Math.max(Math.abs(previous.error), Math.abs(next.error))) {
      // A tangent or a close pair of crossings can lie between two samples.
      let minimum = previous.flow;
      let maximum = next.flow;
      const sign = Math.sign(error);
      for (let step = 0; step < 40; step++) {
        const left = minimum + (maximum - minimum) / 3;
        const right = maximum - (maximum - minimum) / 3;
        const a = residual(left);
        const b = residual(right);
        if (!finite(a) || !finite(b)) break;
        if (sign * a < sign * b) maximum = right;
        else minimum = left;
      }
      const point = minimum + (maximum - minimum) / 2;
      const value = residual(point);
      if (!finite(value)) continue;
      if (Math.abs(value) <= headTolerance) append(point);
      else if (Math.sign(value) !== sign) {
        const left = bisect(residual, previous.flow, point, headTolerance);
        const right = bisect(residual, point, next.flow, headTolerance);
        if (left) append(left.value);
        if (right) append(right.value);
      }
    }
  }
  return { roots: roots.sort((a, b) => a - b), overlap };
}

export function findPumpOperatingPoints(project: HydraulicProject, curve: PumpCurveData): OperatingPoints {
  if (hasFixedLoss(project) || project.target === 'inlet-pressure' || project.target === 'outlet-pressure') {
    return { message: 'Ein Betriebspunkt benötigt bekannte Drücke und ein strömungsabhängiges Widerstandsmodell.' };
  }
  const first = curve.points[0].flow;
  const last = curve.points[curve.points.length - 1].flow;
  const breaks = curve.points.map(({ flow }) => flow);
  if (project.resistance.mode === 'table') {
    for (const { flow } of project.resistance.points) {
      if (finite(flow) && flow > first && flow < last) breaks.push(flow);
    }
  }
  const knots = [...new Set(breaks)].sort((left, right) => left - right);
  let evaluated = false;
  const { roots, overlap } = curveContacts(knots, (flow) => {
    const system = calculateSystem({ ...project, flow, target: 'head' }).result;
    const head = interpolateCurve(curve.series.head, flow);
    if (!system || head === undefined) return undefined;
    evaluated = true;
    return system.head - head;
  });
  if (!evaluated) return { message: 'Für die Schnittpunktsuche fehlen auswertbare Anlagenwerte im Bereich der Pumpenkennlinie.' };
  const points = roots.map((flow) => pumpPointAt(curve, flow)!);
  if (overlap) return { points, overlap, message: 'Pumpen- und Anlagenkennlinie fallen in einem Bereich zusammen. Der Betriebspunkt ist dort nicht eindeutig.' };
  if (points.length > 1) return { points, message: 'Mehrere Schnittpunkte. Wähle bei Bedarf einen Ist-Betriebspunkt ausdrücklich aus.' };
  return points.length ? { points } : { points, message: 'Im gemeinsamen Gültigkeitsbereich wurde kein Schnittpunkt gefunden.' };
}

export function flowDifference(flow: number, reference: number) {
  const absolute = flow - reference;
  const ratio = reference > 0 ? absolute / reference : undefined;
  return { absolute, relative: finite(ratio) ? ratio : undefined };
}
