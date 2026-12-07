import { useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import type { DiagramNode } from '../../../hydraulics/diagram';
import { diagramBoundary, findFitting } from '../../../hydraulics/diagram';
import type { SystemResult } from '../../../hydraulics/hydraulics';
import type { HydraulicProject } from '../../../hydraulics/model';
import { formatNumber } from '../../../hydraulics/units';
import { FittingShape, PumpSymbol, TankSymbol } from '../HydraulicSymbols';
import { grid, pipeRoute, snap, type Point, type Selection } from './diagramEditing';

export const canvasWidth = 800;
export const canvasHeight = 480;
export const initialView = { x: 0, y: 0, scale: 1 };
export const componentDragType = 'application/x-engineering-hub-component';
export type View = typeof initialView;
export type CanvasMode = 'select' | 'place' | 'connect' | 'bypass' | 'pan';

interface Props {
  project: HydraulicProject;
  result?: SystemResult;
  view: View;
  mode: CanvasMode;
  selection?: Selection;
  from?: string;
  useGrid: boolean;
  showValues: boolean;
  onView: (view: View) => void;
  onBlank: (point: Point) => void;
  onPlace: (point: Point) => void;
  onNode: (id: string) => void;
  onPipe: (id: string) => void;
  onMove: (id: string, point: Point) => void;
}

function NodeShape({ node, project }: { node: DiagramNode; project: HydraulicProject }) {
  if (node.kind === 'pump') return <PumpSymbol x={0} y={-2} />;
  const boundary = diagramBoundary(project, node);
  if (boundary?.kind === 'open-tank' || boundary?.kind === 'closed-tank') {
    return <g transform="scale(.7)"><TankSymbol x={0} y={-6} closed={boundary.kind === 'closed-tank'} /></g>;
  }
  if (node.kind === 'junction') return <path d="M-20 0h40M0 0v-18M-4 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0" />;
  if (node.kind === 'measurement' || boundary) return <><circle r="14" /><path d="M-7 4h14m-9-1 7-9" /></>;
  const fitting = findFitting(project, node)?.fitting;
  return <g transform="translate(-19 -11) scale(1.35)"><FittingShape kind={fitting?.kind ?? 'custom'} /></g>;
}

interface Gesture { pointer: number; start: Point; view: View; node?: DiagramNode; moved: boolean }

export function DiagramCanvas({ project, result, view, mode, selection, from, useGrid, showValues, onView, onBlank, onPlace, onNode, onPipe, onMove }: Props) {
  const pattern = useId();
  const arrow = useId();
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | undefined>(undefined);
  const [preview, setPreview] = useState<{ id: string; point: Point }>();
  const nodes = (project.diagram?.nodes ?? []).map((node) => preview?.id === node.id ? { ...node, ...preview.point } : node);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const lanes = new Map<string, string[]>();
  project.pipes.forEach((pipe) => {
    const key = [pipe.startNode, pipe.endNode].sort().join('|');
    const existing = lanes.get(key) ?? [];
    lanes.set(key, [...existing, pipe.id]);
  });

  function svgPoint(event: { clientX: number; clientY: number }) {
    const matrix = svg.current?.getScreenCTM();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : new DOMPoint();
  }

  function worldPoint(point: Point) {
    const x = (point.x - view.x) / view.scale;
    const y = (point.y - view.y) / view.scale;
    return useGrid ? { x: snap(x), y: snap(y) } : { x, y };
  }

  function begin(event: PointerEvent<SVGElement>, node?: DiagramNode) {
    if (event.button !== 0 && event.button !== 1) return;
    if (gesture.current) return;
    event.stopPropagation();
    const isPan = mode === 'pan' || event.button === 1;
    if (node && !isPan && mode !== 'select') { onNode(node.id); return; }
    if (node && !isPan) onNode(node.id);
    const start = svgPoint(event);
    gesture.current = { pointer: event.pointerId, start, view, node: isPan ? undefined : node, moved: false };
    svg.current?.setPointerCapture(event.pointerId);
  }

  function position(current: Gesture, point: Point) {
    const node = current.node!;
    const x = node.x + (point.x - current.start.x) / current.view.scale;
    const y = node.y + (point.y - current.start.y) / current.view.scale;
    return useGrid ? { x: snap(x), y: snap(y) } : { x, y };
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    const point = svgPoint(event);
    const dx = point.x - current.start.x;
    const dy = point.y - current.start.y;
    if (!current.moved && Math.hypot(dx, dy) < 4) return;
    current.moved = true;
    if (current.node) setPreview({ id: current.node.id, point: position(current, point) });
    else if (mode === 'pan' || event.buttons === 4) onView({ ...current.view, x: current.view.x + dx, y: current.view.y + dy });
  }

  function end(event: PointerEvent<SVGSVGElement>, cancelled = false) {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    gesture.current = undefined;
    setPreview(undefined);
    if (cancelled) return;
    const point = svgPoint(event);
    if (current.node && current.moved) onMove(current.node.id, position(current, point));
    if (!current.node && !current.moved && mode !== 'pan' && event.button === 0) {
      onBlank(worldPoint(point));
    }
  }

  function keys(event: React.KeyboardEvent<SVGGElement>, action: () => void) {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); action(); }
  }

  function pipeGraphics(): ReactNode {
    return project.pipes.map((pipe) => {
      const start = byId.get(pipe.startNode);
      const finish = byId.get(pipe.endNode);
      if (!start || !finish) return null;
      const group = lanes.get([start.id, finish.id].sort().join('|')) ?? [pipe.id];
      const lane = (group.indexOf(pipe.id) - (group.length - 1) / 2) * 74;
      const route = pipeRoute(start, finish, lane);
      const calculated = result?.pipes.find(({ id }) => id === pipe.id);
      const selected = selection?.type === 'pipe' && selection.id === pipe.id;
      const bypass = project.diagram?.bypassIds?.includes(pipe.id);
      return <g key={pipe.id} role="button" tabIndex={0} aria-label={`${pipe.name} auswählen`} aria-pressed={selected}
        className="plant-design-pipe" data-disabled={!pipe.enabled || undefined} data-bypass={bypass || undefined}
        onPointerDown={(event) => { if (mode === 'pan' || event.button === 1) begin(event); else if (mode === 'select') { event.stopPropagation(); onPipe(pipe.id); } }}
        onKeyDown={(event) => keys(event, () => onPipe(pipe.id))}>
        <path className="plant-design-pipe-hit" d={route.path} />
        <path className="plant-design-pipe-line" d={route.path} markerEnd={`url(#${arrow})`} />
        <text x={route.x} y={route.y - 6}>{pipe.name}</text>
        {showValues && <text className="plant-design-values" x={route.x} y={route.y + 15}>
          {pipe.length === undefined ? 'L offen' : `L ${formatNumber(pipe.length)} m`}
          {pipe.diameter === undefined ? '' : ` · D ${formatNumber(pipe.diameter * 1000)} mm`}
          {calculated && <tspan x={route.x} dy="1.2em">Δp {formatNumber(calculated.pressureLoss / 1000)} kPa</tspan>}
        </text>}
      </g>;
    });
  }

  return <svg ref={svg} className="plant-design-canvas" data-mode={mode} viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
    role="group" aria-label="Zeichenfläche des Anlagenschemas" onPointerDown={(event) => begin(event)} onPointerMove={move}
    onPointerUp={(event) => end(event)} onPointerCancel={(event) => end(event, true)} onLostPointerCapture={(event) => end(event, true)}
    onDragOver={(event) => { if (event.dataTransfer.types.includes(componentDragType)) event.preventDefault(); }}
    onDrop={(event) => { if (event.dataTransfer.types.includes(componentDragType)) { event.preventDefault(); onPlace(worldPoint(svgPoint(event))); } }}>
    <defs>
      <pattern id={pattern} width={grid} height={grid} patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" /></pattern>
      <marker id={arrow} markerWidth="7" markerHeight="7" refX="7" refY="3.5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 7 3.5 0 7Z" /></marker>
    </defs>
    <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
      {useGrid && <rect className="plant-design-grid" x={-view.x / view.scale} y={-view.y / view.scale}
        width={canvasWidth / view.scale} height={canvasHeight / view.scale} fill={`url(#${pattern})`} />}
      {pipeGraphics()}
      {nodes.map((node) => {
        const selected = selection?.type === 'node' && selection.id === node.id;
        const boundary = diagramBoundary(project, node);
        return <g key={node.id} role="button" tabIndex={0} aria-label={`${node.name} auswählen`} aria-pressed={selected}
          className="plant-design-node" data-connect-from={from === node.id || undefined} transform={`translate(${node.x} ${node.y})`}
          onPointerDown={(event) => begin(event, node)} onKeyDown={(event) => {
            keys(event, () => onNode(node.id));
            const offsets: Record<string, Point> = { ArrowLeft: { x: -grid, y: 0 }, ArrowRight: { x: grid, y: 0 }, ArrowUp: { x: 0, y: -grid }, ArrowDown: { x: 0, y: grid } };
            const offset = offsets[event.key];
            if (!offset || mode !== 'select') return;
            event.preventDefault();
            onMove(node.id, { x: node.x + offset.x, y: node.y + offset.y });
          }}>
          <rect x="-30" y="-25" width="60" height="50" rx="6" />
          <g className="plant-design-symbol"><NodeShape node={node} project={project} /></g>
          <text y="42"><title>{node.name}</title>{node.name.length > 26 ? `${node.name.slice(0, 24)}…` : node.name}</text>
          {showValues && boundary && <text className="plant-design-values" y="59">{node.boundarySlot === 'inlet' ? 'Eintritt' : node.boundarySlot === 'outlet' ? 'Austritt' : 'Randbedingung'}{boundary.elevation === undefined ? '' : ` · z ${formatNumber(boundary.elevation)} m`}</text>}
        </g>;
      })}
    </g>
  </svg>;
}
