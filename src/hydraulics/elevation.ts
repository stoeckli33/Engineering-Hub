import type { AnalysisIssue } from './hydraulics';
import type { ElevationSetup, HydraulicProject, PipeSegment } from './model';

const finite = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value);
const equalHeight = (a: number, b: number) => Math.abs(a - b) <= 1e-8 + 8 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b));

export const automaticElevationDefaults = { mode: 'automatic', inletOffset: 0, pumpOffset: 0, outletOffset: 0 } as const satisfies ElevationSetup;

export function effectivePipeElevationChange(pipe: PipeSegment) {
  if (pipe.elevationChange !== undefined) return pipe.elevationChange;
  if (finite(pipe.startElevation) && finite(pipe.endElevation)) return pipe.endElevation - pipe.startElevation;
}

interface Edge { start: string; end: string; delta?: number; name: string; field: string }

function sections(pipes: readonly PipeSegment[], side: string) {
  const boundaries = Array.from({ length: pipes.length + 1 }, (_, index) => {
    const previous = pipes[index - 1]?.endNode.trim();
    const next = pipes[index]?.startNode.trim();
    return previous || next || `\u0000${side}-${index}`;
  });
  return pipes.map((pipe, index) => ({ pipe, start: pipe.startNode.trim() || boundaries[index], end: pipe.endNode.trim() || boundaries[index + 1] }));
}

function terminal(edges: readonly Edge[], beginning: boolean) {
  const starts = new Set(edges.map(({ start, end }) => beginning ? start : end));
  const ends = new Set(edges.map(({ start, end }) => beginning ? end : start));
  const candidates = [...starts].filter((node) => !ends.has(node));
  if (candidates.length === 1) return candidates[0];
}

export function resolveGeodeticElevation(project: HydraulicProject) {
  const { elevation, inlet, outlet, pumpElevation } = project;
  const automatic = elevation?.mode === 'automatic' && project.resistance.mode === 'sections';
  const closed = project.layout === 'closed-loop';
  const issues: AnalysisIssue[] = [];
  function issue(message: string, severity: AnalysisIssue['severity'], ...fields: string[]) {
    issues.push({ message, severity, fields });
  }

  const active = project.pipes.filter(({ enabled }) => enabled);
  const suction = sections(active.filter(({ side }) => side === 'suction'), 'suction');
  const discharge = sections(active.filter(({ side }) => side !== 'suction'), 'discharge');
  const rows = [...suction, ...discharge];
  const edges: Edge[] = rows.map(({ pipe, start, end }) => {
    const delta = effectivePipeElevationChange(pipe);
    const field = `pipe.${pipe.id}.elevationChange`;
    if (delta !== undefined && (!finite(delta) || (finite(pipe.length) && pipe.length >= 0 && Math.abs(delta) > pipe.length && !equalHeight(Math.abs(delta), pipe.length)))) {
      issue(`${pipe.name}: Die Höhendifferenz muss endlich sein und ihr Betrag darf die Rohrlänge nicht überschreiten.`, 'error', field);
    } else if (delta === undefined && automatic) {
      issue(`${pipe.name}: Gib die Höhendifferenz des Rohres ein.`, 'missing', field);
    }
    return { start, end, delta, name: pipe.name, field };
  });

  const inletEdges = suction.length ? edges.slice(0, suction.length) : edges;
  const outletEdges = discharge.length ? edges.slice(suction.length) : edges;
  const first = terminal(inletEdges, true) ?? (closed ? inletEdges[0]?.start : undefined);
  const last = terminal(outletEdges, false) ?? (closed ? outletEdges.at(-1)?.end : undefined);
  const suctionEnd = terminal(edges.slice(0, suction.length), false) ?? suction.at(-1)?.end;
  const dischargeStart = terminal(edges.slice(suction.length), true) ?? discharge[0]?.start;
  const pumpOffset = elevation?.pumpOffset;
  const inletOffset = elevation?.inletOffset;
  const outletOffset = elevation?.outletOffset;

  if (automatic) {
    if (rows.length === 0 && !closed) issue('Für die automatische geodätische Höhe fehlen aktive Rohrabschnitte.', 'missing', 'elevation.mode');
    for (const [key, value, label] of [
      ['inletOffset', inletOffset, 'am Eintritt'], ['pumpOffset', pumpOffset, 'zwischen den Pumpenstutzen'], ['outletOffset', outletOffset, 'am Austritt'],
    ] as const) {
      if (closed && key !== 'pumpOffset') continue;
      if (!finite(value)) issue(`Gib die zusätzliche Höhendifferenz ${label} ein.`, value === undefined ? 'missing' : 'error', `elevation.${key}`);
    }
  }

  if (suctionEnd && dischargeStart && finite(pumpOffset)) {
    edges.push({ start: suctionEnd, end: dischargeStart, delta: pumpOffset, name: 'Pumpenstutzen', field: 'elevation.pumpOffset' });
  }
  if (closed && first && last && elevation && (automatic || edges.every(({ delta }) => finite(delta)))) {
    const closingDelta = suctionEnd && dischargeStart ? 0 : pumpOffset ?? 0;
    edges.push({ start: last, end: first, delta: closingDelta, name: 'Kreislaufschluss', field: 'elevation.pumpOffset' });
  }

  const adjacency = new Map<string, { node: string; delta: number; edge: Edge }[]>();
  for (const edge of edges) {
    if (!finite(edge.delta)) continue;
    const out = adjacency.get(edge.start) ?? [];
    out.push({ node: edge.end, delta: edge.delta, edge });
    adjacency.set(edge.start, out);
    const back = adjacency.get(edge.end) ?? [];
    back.push({ node: edge.start, delta: -edge.delta, edge });
    adjacency.set(edge.end, back);
  }

  const anchors = rows.flatMap(({ pipe, start, end }) => [
    { node: start, height: pipe.startElevation, name: pipe.name }, { node: end, height: pipe.endElevation, name: pipe.name },
  ]);
  if (automatic && !closed && first && finite(inlet.elevation) && finite(inletOffset)) {
    anchors.push({ node: first, height: inlet.elevation + inletOffset, name: 'Eintritt' });
  }
  const nodes = new Map<string, number>();
  const components = new Map<string, string>();
  const conflicting = new Set<Edge>();
  for (const root of [...anchors.filter(({ height }) => finite(height)), ...[first, ...adjacency.keys()].filter((node) => node !== undefined).map((node) => ({ node, height: 0 }))]) {
    if (nodes.has(root.node)) continue;
    nodes.set(root.node, root.height!);
    components.set(root.node, root.node);
    const queue = [root.node];
    for (const from of queue) {
      for (const { node, delta, edge } of adjacency.get(from) ?? []) {
        const height = nodes.get(from)! + delta;
        const existing = nodes.get(node);
        if (!finite(height) || (existing !== undefined && !equalHeight(existing, height))) conflicting.add(edge);
        else if (existing === undefined) {
          nodes.set(node, height);
          components.set(node, root.node);
          queue.push(node);
        }
      }
    }
  }
  for (const edge of conflicting) issue(`Widersprüchliche Knoten- oder Kreislaufhöhen bei «${edge.name}».`, 'error', edge.field);
  for (const { node, height, name } of anchors) {
    const resolved = nodes.get(node);
    if (finite(height) && finite(resolved) && !equalHeight(height, resolved)) issue(`«${name}»: Die angegebene Knoten­höhe widerspricht der Rohrnetzgeometrie.`, 'error', 'elevation.mode');
  }

  const start = first === undefined ? undefined : nodes.get(first);
  const finish = last === undefined ? undefined : nodes.get(last);
  const connected = first !== undefined && last !== undefined && components.has(first) && components.get(first) === components.get(last)
    && rows.every(({ start, end }) => components.get(start) === components.get(first) && components.get(end) === components.get(first));
  const pumpTerm = suctionEnd && dischargeStart ? 0 : pumpOffset;
  let geometricHead: number | undefined;
  const networkInlet = finite(start) && finite(inletOffset) ? start - inletOffset : undefined;
  let networkOutlet: number | undefined;
  if (connected && finite(networkInlet) && finite(finish) && finite(outletOffset) && finite(pumpTerm)) {
    networkOutlet = finish + outletOffset + pumpTerm;
    geometricHead = networkOutlet - networkInlet;
  }
  if (automatic && rows.length && !connected && !issues.some(({ severity }) => severity === 'missing')) {
    issue('Das Rohrnetz besitzt keinen durchgehenden Höhenpfad zwischen den Bilanzgrenzen. Prüfe die Start- und Endknoten.', 'error', 'elevation.mode');
  }

  const manual = elevation?.mode === 'manual';
  const manualHead = elevation?.manualHead;
  if (manual && !closed && !finite(manualHead)) issue('Gib die manuelle geodätische Förderhöhe ein.', manualHead === undefined ? 'missing' : 'error', 'elevation.manualHead');
  if (manual && !closed && finite(manualHead) && finite(geometricHead) && !equalHeight(manualHead, geometricHead)) {
    issue('Die manuelle geodätische Förderhöhe weicht von der Rohrnetzgeometrie ab.', 'warning', 'elevation.manualHead');
  }
  if (automatic && !closed && finite(networkOutlet) && finite(outlet.elevation) && !equalHeight(networkOutlet, outlet.elevation)) {
    issue('Die gespeicherte Austrittshöhe weicht von der berechneten Rohrnetzgeometrie ab.', 'warning', 'outlet.elevation');
  }
  const explicitHead = finite(inlet.elevation) && finite(outlet.elevation) ? outlet.elevation - inlet.elevation : undefined;
  const head = closed ? 0 : manual ? manualHead : automatic ? geometricHead : explicitHead;
  const inletElevation = automatic ? networkInlet ?? inlet.elevation : inlet.elevation;
  const outletElevation = manual && finite(manualHead) ? (inletElevation ?? 0) + manualHead : automatic ? networkOutlet : outlet.elevation;
  const suctionNodeHeight = suctionEnd === undefined ? undefined : nodes.get(suctionEnd);
  const invalidSuctionElevation = issues.some(({ severity, fields }) => severity === 'error' && fields?.some((field) =>
    field === 'elevation.mode' || field === 'elevation.pumpOffset' || suction.some(({ pipe }) => field === `pipe.${pipe.id}.elevationChange`)));
  const calculatedFlange = automatic && !closed && suctionEnd && first && components.has(first)
    && components.get(suctionEnd) === components.get(first) && finite(networkInlet) && !invalidSuctionElevation ? suctionNodeHeight : undefined;
  if (finite(calculatedFlange) && finite(pumpElevation) && !equalHeight(calculatedFlange, pumpElevation)) {
    issue('Die gespeicherte Saugflanschhöhe weicht von der berechneten Rohrnetzgeometrie ab.', 'warning', 'pumpElevation');
  }
  const suctionFlangeElevation = calculatedFlange ?? pumpElevation;
  const anchored = new Set(anchors.filter(({ height }) => finite(height)).map(({ node }) => components.get(node)));
  const pipeElevations = new Map(rows.map(({ pipe, start, end }) => [pipe.id, {
    start: (automatic && connected) || anchored.has(components.get(start)) ? nodes.get(start) : pipe.startElevation,
    end: (automatic && connected) || anchored.has(components.get(end)) ? nodes.get(end) : pipe.endElevation,
  }]));
  return { head, inletElevation, outletElevation, suctionFlangeElevation, pipeElevations, issues, automatic };
}
