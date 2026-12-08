import { bindFittings, connectDiagramNodes, diagramBoundary, findFitting, isBoundaryNode, type BoundarySlot, type DiagramKind, type DiagramNode } from '../../../hydraulics/diagram';
import { newId, type Boundary, type HydraulicProject, type LossElement, type PipeSegment } from '../../../hydraulics/model';
import { createFitting } from '../../../hydraulics/referenceData';
import { createProject } from '../projectDefaults';

export const nodeKinds: Record<DiagramKind, [label: string, short: string]> = {
  'open-tank': ['Offener Behälter', 'B'], 'closed-tank': ['Geschlossener Behälter', 'B'], 'pressure-boundary': ['Druckrandbedingung', 'D'],
  pump: ['Pumpe', 'P'], junction: ['T-Stück / Verzweigung', 'T'], consumer: ['Verbraucher', 'V'],
  'heat-exchanger': ['Wärmetauscher', 'WT'], measurement: ['Messstelle', 'M'], fitting: ['Armatur oder Einbau', 'A'],
};

export const grid = 20;
export const snap = (value: number) => Math.round(value / grid) * grid;
export type Point = { x: number; y: number };
export type Selection = { type: 'node' | 'pipe'; id: string };

export function placeNode(project: HydraulicProject, kind: DiagramKind, position: Point, fitting?: LossElement) {
  const diagram = project.diagram ?? { nodes: [] };
  const [label, prefix] = nodeKinds[kind];
  const names = new Set(diagram.nodes.map(({ name }) => name));
  const base = fitting?.name ?? label;
  let number = 1;
  while (names.has(`${prefix} ${number} · ${base}`)) number++;
  const boundarySlot = !isBoundaryNode(kind) ? undefined
    : !diagram.nodes.some((node) => node.boundarySlot === 'inlet') ? 'inlet'
      : !diagram.nodes.some((node) => node.boundarySlot === 'outlet') ? 'outlet' : undefined;
  const defaultFitting = kind === 'heat-exchanger' || kind === 'consumer' ? createFitting('equipment') : undefined;
  const node: DiagramNode = { id: newId(), name: `${prefix} ${number} · ${base}`, kind, ...position, boundarySlot, draftFitting: fitting ?? defaultFitting };
  const next: HydraulicProject = { ...project, diagram: { ...diagram, nodes: [...diagram.nodes, node] } };
  if (boundarySlot) next[boundarySlot] = { ...next[boundarySlot], kind: kind === 'pressure-boundary' ? 'pipe-section' : kind as 'open-tank' | 'closed-tank' };
  return { project: next, node };
}

export function changeNode(project: HydraulicProject, node: DiagramNode): HydraulicProject {
  if (!project.diagram) return project;
  return { ...project, diagram: { ...project.diagram, nodes: project.diagram.nodes.map((item) => item.id === node.id ? node : item) } };
}

export function setNodeBoundary(project: HydraulicProject, node: DiagramNode, boundary: Boundary, slot = node.boundarySlot): HydraulicProject {
  const next = changeNode(project, { ...node, boundarySlot: slot, draftBoundary: slot ? undefined : boundary });
  if (!slot) return next;
  const displaced = project.diagram?.nodes.find((item) => item.id !== node.id && item.boundarySlot === slot);
  const reassigned = displaced ? changeNode(next, { ...displaced, boundarySlot: undefined, draftBoundary: project[slot] }) : next;
  return { ...reassigned, [slot]: boundary };
}

export function assignBoundarySlot(project: HydraulicProject, node: DiagramNode, slot: BoundarySlot | undefined): HydraulicProject {
  const boundary = diagramBoundary(project, node);
  if (!boundary) return project;
  return setNodeBoundary(project, { ...node, boundarySlot: slot }, boundary, slot);
}

export function changePipe(project: HydraulicProject, pipe: PipeSegment): HydraulicProject {
  // Keep a placed fitting with its node when the pipe's destination is reassigned.
  const previous = project.pipes.find(({ id }) => id === pipe.id);
  const owner = previous?.endNode !== pipe.endNode && project.diagram?.nodes.find(({ id }) => id === previous?.endNode);
  const attached = owner ? previous?.fittings.find(({ id }) => id === owner.fittingId) : undefined;
  const draft = owner && attached ? changeNode(project, { ...owner, fittingId: undefined, draftFitting: attached }) : project;
  return bindFittings({ ...draft, pipes: draft.pipes.map((item) => item.id === pipe.id ? { ...pipe,
    fittings: attached ? pipe.fittings.filter(({ id }) => id !== attached.id) : pipe.fittings } : item) });
}

export function duplicateSelection(project: HydraulicProject, selection: Selection) {
  if (selection.type === 'node') {
    const node = project.diagram?.nodes.find(({ id }) => id === selection.id);
    if (!node) return;
    const original = findFitting(project, node)?.fitting;
    const copy = placeNode(project, node.kind, { x: snap(node.x + 60), y: snap(node.y + 60) }, original && { ...original, id: newId() });
    const boundary = diagramBoundary(project, node);
    if (boundary) copy.project = setNodeBoundary(copy.project, copy.node, { ...boundary });
    const primary = project.diagram?.nodes.find(({ kind }) => kind === 'pump')?.id === node.id;
    const data = primary && project.pumpSetup?.primary ? { pump: project.pumpSetup.primary, elevation: project.pumpElevation, speed: project.pumpSetup.speeds?.reference } : node.localPump;
    if (data) copy.project = changeNode(copy.project, { ...copy.node, localPump: { ...data, pump: {
      id: newId(), curve: data.pump.curve.map((row) => ({ id: newId(), values: { ...row.values } })),
    } } });
    return copy;
  }
  const pipe = project.pipes.find(({ id }) => id === selection.id);
  if (!pipe) return;
  const copy = { ...pipe, id: newId(), name: `${pipe.name} (Kopie)`, fittings: pipe.fittings.map((item) => ({ ...item, id: newId() })) };
  const diagram = project.diagram?.bypassIds?.includes(pipe.id) ? { ...project.diagram, bypassIds: [...project.diagram.bypassIds, copy.id] } : project.diagram;
  return { project: { ...project, diagram, pipes: [...project.pipes, copy] }, pipe: copy };
}

export function pipeRoute(from: Point, to: Point, lane = 0) {
  const direction = to.x >= from.x ? 1 : -1;
  if (Math.abs(from.x - to.x) < 72) {
    const side = lane < 0 ? -1 : 1;
    const edge = side < 0 ? Math.min(from.x, to.x) : Math.max(from.x, to.x);
    const detour = edge + side * (65 + Math.abs(lane));
    const labelY = (from.y + to.y) / 2;
    return { path: `M${from.x + side * 30} ${from.y}H${detour}V${to.y}H${to.x + side * 30}`, x: detour, y: labelY };
  }
  const start = from.x + direction * 30;
  const end = to.x - direction * 30;
  const middle = (start + end) / 2;
  if (!lane) return { path: `M${start} ${from.y}H${middle}V${to.y}H${end}`,
    x: from.y === to.y ? middle : (start + middle) / 2, y: from.y };
  const cross = (from.y + to.y) / 2 + lane;
  const clearance = Math.min(28, Math.abs(end - start) / 4) * direction;
  return { path: `M${start} ${from.y}H${start + clearance}V${cross}H${end - clearance}V${to.y}H${end}`, x: middle, y: cross };
}

interface Template { id: string; title: string; description: string; create: () => HydraulicProject }

function twoTanks() {
  let project: HydraulicProject = { ...createProject(), name: 'Förderung zwischen Behältern', flow: 0.01 };
  const locations: Array<[DiagramKind, Point]> = [['open-tank', { x: 120, y: 240 }], ['pump', { x: 380, y: 240 }], ['open-tank', { x: 660, y: 160 }]];
  const ids: string[] = [];
  for (const [kind, position] of locations) {
    const added = placeNode(project, kind, position);
    project = added.project;
    ids.push(added.node.id);
  }
  project = connectDiagramNodes(connectDiagramNodes(project, ids[0], ids[1]), ids[1], ids[2]);
  return { ...project, outlet: { ...project.outlet, elevation: 8 }, pipes: project.pipes.map((pipe, index) => ({
    ...pipe, length: index === 0 ? 10 : 50, diameter: 0.1, roughness: 0.0000457,
    fittings: [createFitting(index === 0 ? 'entrance' : 'exit')],
  })) };
}

function circuit() {
  const first = placeNode({ ...createProject(), name: 'Geschlossener Kühlkreislauf', layout: 'closed-loop', flow: 0.008 }, 'pump', { x: 180, y: 240 });
  const second = placeNode(first.project, 'heat-exchanger', { x: 580, y: 240 });
  let project = connectDiagramNodes(second.project, first.node.id, second.node.id);
  project = connectDiagramNodes(project, second.node.id, first.node.id);
  return { ...project, pipes: project.pipes.map((pipe) => ({ ...pipe, length: 25, diameter: 0.08, roughness: 0.0000457,
    fittings: pipe.fittings.map((item) => ({ ...item, value: 8000, referenceFlow: 0.008, source: 'Synthetischer Beispielwert' })),
  })) };
}

export const templates: readonly Template[] = [
  { id: 'two-tanks', title: 'Zwei offene Behälter', description: 'Offener Strang mit Pumpe, Saug- und Druckleitung.', create: twoTanks },
  { id: 'closed-loop', title: 'Geschlossener Kühlkreislauf', description: 'Umlauf mit Pumpe und Wärmetauscher.', create: circuit },
];
