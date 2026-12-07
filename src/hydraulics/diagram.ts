import { createPipe, type Boundary, type HydraulicProject, type HydraulicPump, type LossElement, type PipeSegment } from './model';

export const diagramKinds = ['open-tank', 'closed-tank', 'pressure-boundary', 'pump', 'junction', 'consumer', 'heat-exchanger', 'measurement', 'fitting'] as const;
export type DiagramKind = typeof diagramKinds[number];
export type BoundarySlot = 'inlet' | 'outlet';

export interface DiagramNode {
  id: string;
  name: string;
  kind: DiagramKind;
  x: number;
  y: number;
  boundarySlot?: BoundarySlot;
  draftBoundary?: Boundary;
  localPump?: { pump: HydraulicPump; elevation?: number; speed?: number };
  fittingId?: string;
  draftFitting?: LossElement;
}

export interface HydraulicDiagram {
  nodes: DiagramNode[];
  bypassIds?: string[];
}

export function isBoundaryNode(kind: DiagramKind) {
  return kind === 'open-tank' || kind === 'closed-tank' || kind === 'pressure-boundary';
}

export function diagramBoundary(project: HydraulicProject, node: DiagramNode): Boundary | undefined {
  if (node.boundarySlot) return project[node.boundarySlot];
  if (node.draftBoundary) return node.draftBoundary;
  if (!isBoundaryNode(node.kind)) return;
  return { kind: node.kind === 'pressure-boundary' ? 'pipe-section' : node.kind as 'open-tank' | 'closed-tank', pressureReference: 'gauge' };
}

export function findFitting(project: HydraulicProject, node: DiagramNode) {
  if (node.draftFitting) return { fitting: node.draftFitting };
  for (const pipe of project.pipes) {
    const fitting = pipe.fittings.find(({ id }) => id === node.fittingId);
    if (fitting) return { fitting, pipe };
  }
}

export function updateDiagramFitting(project: HydraulicProject, node: DiagramNode, fitting: LossElement): HydraulicProject {
  const owner = findFitting(project, node)?.pipe;
  if (owner) return { ...project, pipes: project.pipes.map((pipe) => pipe.id === owner.id
    ? { ...pipe, fittings: pipe.fittings.map((item) => item.id === fitting.id ? fitting : item) } : pipe) };
  return bindFittings({ ...project, diagram: { ...project.diagram, nodes: (project.diagram?.nodes ?? []).map((item) => item.id === node.id
    ? { ...item, fittingId: undefined, draftFitting: fitting } : item) } });
}

export function bindFittings(project: HydraulicProject): HydraulicProject {
  if (!project.diagram?.nodes.some(({ draftFitting }) => draftFitting)) return project;
  const pipes = [...project.pipes];
  const nodes = project.diagram.nodes.map((node) => {
    const fitting = node.draftFitting;
    if (!fitting) return node;
    const incoming = pipes.filter((pipe) => pipe.enabled && pipe.endNode === node.id);
    if (incoming.length !== 1) return node;
    const pipe = incoming[0];
    pipes[pipes.indexOf(pipe)] = { ...pipe, fittings: [...pipe.fittings, fitting] };
    return { ...node, draftFitting: undefined, fittingId: fitting.id };
  });
  return { ...project, pipes, diagram: { ...project.diagram, nodes } };
}

export function connectDiagramNodes(project: HydraulicProject, from: string, to: string, bypass = false): HydraulicProject {
  const diagram = project.diagram;
  if (!diagram || from === to || ![from, to].every((id) => diagram.nodes.some((node) => node.id === id))) return project;
  const pipe = createPipe();
  const id = pipe.id;
  const prefix = bypass ? 'Bypass' : 'R';
  const names = new Set(project.pipes.map(({ name }) => name));
  let number = 1;
  while (names.has(`${prefix} ${number}`)) number++;
  return bindFittings({ ...project, pipes: [...project.pipes, { ...pipe, name: `${prefix} ${number}`, startNode: from, endNode: to }],
    diagram: bypass ? { ...diagram, bypassIds: [...(diagram.bypassIds ?? []), id] } : diagram });
}

export function removeDiagramItems(project: HydraulicProject, pipeIds: ReadonlySet<string>, nodeId?: string): HydraulicProject {
  const diagram = project.diagram;
  if (!diagram) return project;
  const removed = diagram.nodes.find(({ id }) => id === nodeId);
  const removedPipes = project.pipes.filter((pipe) => pipeIds.has(pipe.id) || pipe.startNode === nodeId || pipe.endNode === nodeId);
  const removedIds = new Set(removedPipes.map(({ id }) => id));
  const pipes = project.pipes.filter(({ id }) => !removedIds.has(id)).map((pipe) => ({ ...pipe,
    fittings: pipe.fittings.filter(({ id }) => id !== removed?.fittingId) }));
  let nodes = diagram.nodes.filter(({ id }) => id !== nodeId).map((node) => {
    const attached = removedPipes.flatMap(({ fittings }) => fittings).find(({ id }) => id === node.fittingId);
    return attached ? { ...node, fittingId: undefined, draftFitting: attached } : node;
  });
  let retained = project;
  if (removed?.kind === 'pump' && removed.id === diagram.nodes.find(({ kind }) => kind === 'pump')?.id) {
    const next = nodes.find(({ kind }) => kind === 'pump');
    const local = next?.localPump;
    retained = { ...project, pumpSetup: local ? { primary: local.pump, speeds: { reference: local.speed } } : undefined, pumpElevation: local?.elevation };
    if (next && local) nodes = nodes.map((node) => node.id === next.id ? { ...node, localPump: undefined } : node);
  }
  return bindFittings({ ...retained, pipes, diagram: { nodes, bypassIds: diagram.bypassIds?.filter((id) => !removedIds.has(id)) } });
}

export function updateDiagramPipes(project: HydraulicProject, pipes: PipeSegment[]): HydraulicProject {
  if (!project.diagram) return { ...project, pipes };
  const supplied = new Set(pipes.map(({ id }) => id));
  const removed = new Set(project.pipes.filter(({ id }) => !supplied.has(id)).map(({ id }) => id));
  return removed.size ? removeDiagramItems(project, removed) : bindFittings({ ...project, pipes });
}

export type DiagramPath = { layout: HydraulicProject['layout']; pipes: PipeSegment[] } | { issue: string; pending?: boolean };

export function diagramPath(project: HydraulicProject): DiagramPath | undefined {
  const diagram = project.diagram;
  if (!diagram) return;
  const pipes = project.pipes.filter(({ enabled }) => enabled);
  if (!pipes.length) return { issue: 'Verbinde die Komponenten mit Rohrleitungen, um die Anlage zu berechnen.', pending: true };
  const nodes = new Map(diagram.nodes.map((node) => [node.id, node]));
  const incoming = new Map<string, PipeSegment>();
  const outgoing = new Map<string, PipeSegment>();
  for (const pipe of pipes) {
    if (!nodes.has(pipe.startNode) || !nodes.has(pipe.endNode)) return { issue: 'Verbinde beide Enden aller aktiven Rohrleitungen im Schema.', pending: true };
    if (outgoing.has(pipe.startNode) || incoming.has(pipe.endNode)) {
      return { issue: 'Das Schema enthält eine Verzweigung oder einen parallelen Fliessweg. Dafür steht hier noch keine Netzberechnung zur Verfügung.' };
    }
    outgoing.set(pipe.startNode, pipe);
    incoming.set(pipe.endNode, pipe);
  }
  const boundaries = diagram.nodes.filter(({ kind }) => isBoundaryNode(kind));
  const pumps = diagram.nodes.filter(({ kind }) => kind === 'pump');
  if (pumps.length > 1) return { issue: 'Mehrere Pumpenknoten im Schema benötigen ein eigenes Netzmodell.' };
  const start = boundaries.find(({ boundarySlot }) => boundarySlot === 'inlet');
  const end = boundaries.find(({ boundarySlot }) => boundarySlot === 'outlet');
  const loop = boundaries.length === 0 && pumps.length === 1;
  if (!loop && (boundaries.length !== 2 || !start || !end || incoming.has(start.id) || outgoing.has(end.id))) {
    return { issue: 'Ein offener Strang benötigt genau einen Eintritt und einen Austritt in Fliessrichtung. Ein Umlauf benötigt eine Pumpe.', pending: boundaries.length <= 2 };
  }
  const first = loop ? pumps[0].id : start!.id;
  const visited = new Set<string>();
  const ordered: PipeSegment[] = [];
  let nodeId = first;
  let downstream = loop || !pumps.length;
  while (!visited.has(nodeId)) {
    visited.add(nodeId);
    const node = nodes.get(nodeId)!;
    if (node.kind === 'pump') downstream = true;
    const edge = outgoing.get(nodeId);
    if (!edge) break;
    ordered.push({ ...edge, side: downstream ? 'discharge' : 'suction' });
    nodeId = edge.endNode;
  }
  if (ordered.length !== pipes.length || visited.size !== nodes.size || (loop ? nodeId !== first : nodeId !== end!.id)) {
    return { issue: 'Das Schema muss einen durchgehenden Strang oder einen einzelnen geschlossenen Umlauf bilden.', pending: true };
  }
  for (const node of diagram.nodes) {
    if (node.kind !== 'fitting' && node.kind !== 'heat-exchanger' && node.kind !== 'consumer') continue;
    if (!incoming.get(node.id)?.fittings.some(({ id }) => id === node.fittingId)) {
      return { issue: `${node.name}: Der Widerstand muss der einlaufenden Rohrleitung zugeordnet sein.`, pending: true };
    }
  }
  // In a closed circuit, the edge returning to the pump is the suction section.
  if (loop) ordered[ordered.length - 1] = { ...ordered.at(-1)!, side: 'suction' };
  return { layout: loop ? 'closed-loop' : 'open-path', pipes: [...ordered, ...project.pipes.filter(({ enabled }) => !enabled)] };
}
