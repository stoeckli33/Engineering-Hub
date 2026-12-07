import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../../../app/App';
import { componentChoices, customComponents, removeCustomComponent, saveCustomComponent } from '../../../hydraulics/componentLibrary';
import { instantiatePump, pumpLibrary } from '../../../hydraulics/catalogData';
import { connectDiagramNodes, diagramBoundary, diagramPath, findFitting, removeDiagramItems, updateDiagramFitting } from '../../../hydraulics/diagram';
import { calculateSystem, suctionLossAt } from '../../../hydraulics/hydraulics';
import type { HydraulicProject } from '../../../hydraulics/model';
import { duplicateProject, parseProjectLibrary, readProjectLibrary, writeProjectLibrary } from '../../../hydraulics/projectLibrary';
import { parseHydraulicProject, serializeHydraulicProject } from '../../../hydraulics/projectStorage';
import { createFitting } from '../../../hydraulics/referenceData';
import { exercisePipe, exerciseProjects } from '../exerciseProjects';
import { plantDesignPath, plantEditorPath, plantProjectsPath, pumpEngineeringPath } from '../paths';
import { createExampleProject, createProject } from '../project';
import { assignBoundarySlot, changeNode, changePipe, duplicateSelection, pipeRoute, placeNode, setNodeBoundary, templates } from './diagramEditing';

describe('PIPEBRAIN STEP 2', () => {
  it('registers the design overview, project library and editor next to calculation', () => {
    const page = (path: string) => renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
    expect(page(pumpEngineeringPath)).toContain(`href="${plantDesignPath}"`);
    const design = page(plantDesignPath);
    expect(design).toContain(`href="${plantEditorPath}"`);
    expect(design).toContain(`href="${plantProjectsPath}"`);
    expect(page(plantProjectsPath)).toContain('Projekt als JSON importieren');
    expect(page(plantEditorPath)).toContain('Grafischer Anlageneditor');
  });

  it('takes immutable catalogue defaults and persists custom snapshots separately', () => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key), setItem: (key: string, json: string) => stored.set(key, json) });
    const preset = componentChoices([], 'kugelhahn crane')[0];
    const first = preset.instantiate();
    expect(first).toMatchObject({ method: 'crane', value: 3, reference: 'pipe' });
    first.value = 5;
    expect(preset.instantiate().value).toBe(3);
    try {
      expect(saveCustomComponent(first, 'Mein Prüfbauteil')).toBe(true);
      const custom = componentChoices(customComponents(), 'prüfbauteil')[0];
      expect(custom.instantiate()).toMatchObject({ value: 5, count: 1 });
      expect(custom.instantiate().id).not.toBe(custom.instantiate().id);
      first.value = 7;
      expect(custom.instantiate().value).toBe(5);
      expect(JSON.parse(stored.get('engineering-hub.hydraulic-components')!)).toHaveLength(1);
      expect(removeCustomComponent(custom.id)).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });

  it('calculates valve opening and the permanent loss of a gradual expansion from their actual parameters', () => {
    const project = createExampleProject();
    const pipe = project.pipes[0];
    const positioned = { ...createFitting('control-valve'), method: 'valve-position' as const, valveCharacteristic: 'equal-percentage' as const,
      value: 40, opening: 0.5, rangeability: 16 };
    pipe.fittings = [positioned];
    const actual = calculateSystem(project).result?.pipes[0].fittings[0].pressureLoss;
    pipe.fittings = [{ ...positioned, method: 'kv', value: 10 }];
    expect(actual).toBe(calculateSystem(project).result?.pipes[0].fittings[0].pressureLoss);
    pipe.fittings = [{ ...positioned, opening: 0 }];
    expect(calculateSystem(project).result).toBeUndefined();
    pipe.fittings = [{ ...createFitting('expansion-crane'), outletArea: Math.PI * 0.2 ** 2 / 4, coneAngle: Math.PI / 6 }];
    expect(calculateSystem(project).result!.pipes[0].fittings[0].zeta).toBeCloseTo(2.6 * Math.sin(Math.PI / 12) * 0.75 ** 2, 12);
  });

  it('binds a placed fitting to the incoming pipe, changes the same instance and retains it when a pipe is removed', () => {
    const input = placeNode(createProject(), 'open-tank', { x: 20, y: 60 });
    const part = placeNode(input.project, 'fitting', { x: 200, y: 60 }, createFitting('entrance'));
    const output = placeNode(part.project, 'open-tank', { x: 400, y: 60 });
    const one = connectDiagramNodes(output.project, input.node.id, part.node.id);
    const both = connectDiagramNodes(one, part.node.id, output.node.id);
    const attached = both.diagram!.nodes.find(({ id }) => id === part.node.id)!;
    const fitting = findFitting(both, attached)!;
    expect(fitting.pipe?.id).toBe(both.pipes[0].id);
    expect(attached.draftFitting).toBeUndefined();
    const changed = updateDiagramFitting(both, attached, { ...fitting.fitting, count: 3 });
    expect(changed.pipes[0].fittings[0].count).toBe(3);
    const removed = removeDiagramItems(changed, new Set([fitting.pipe!.id]));
    expect(removed.diagram?.nodes.find(({ id }) => id === attached.id)?.draftFitting?.count).toBe(3);
  });

  it.each(templates)('keeps geometry orthogonal and independent of hydraulics in $title', (template) => {
    const project = template.create();
    const result = calculateSystem(project).result!;
    expect(result.head).toBeGreaterThan(0);
    const node = project.diagram!.nodes[0];
    const moved = changeNode(project, { ...node, x: node.x + 220, y: node.y + 50 });
    expect(moved.pipes).toBe(project.pipes);
    expect(calculateSystem(moved).result?.head).toBe(result.head);
    expect(pipeRoute(node, project.diagram!.nodes[1]).path).toMatch(/^M[-0-9. ]+(?:[HV][-0-9.]+)+$/);
    const longer = changePipe(moved, { ...moved.pipes[0], length: moved.pipes[0].length! + 12 });
    expect(calculateSystem(longer).result!.head).toBeGreaterThan(result.head);
  });

  it('refuses branches, parallel bypasses and detached pipes instead of calculating a fictional series system', () => {
    const project = templates[0].create();
    const [inlet, pump, outlet] = project.diagram!.nodes;
    const bypass = connectDiagramNodes(project, inlet.id, outlet.id, true);
    expect(bypass.diagram?.bypassIds).toEqual([bypass.pipes.at(-1)?.id]);
    expect(calculateSystem(bypass).issues[0].message).toMatch(/Verzweigung|parallel/);
    expect(calculateSystem(bypass).result).toBeUndefined();
    expect(suctionLossAt(bypass, project.flow!)).toBeUndefined();
    const missing = changePipe(project, { ...project.pipes[0], endNode: '' });
    expect(calculateSystem(missing).result).toBeUndefined();
    const restored = changePipe(missing, { ...missing.pipes[0], endNode: pump.id });
    expect(calculateSystem(restored).result?.head).toBe(calculateSystem(project).result?.head);
  });

  it('preserves the independent data of additional boundaries and pumps during reassignment', () => {
    const template = templates[0].create();
    const [inlet, originalPump] = template.diagram!.nodes;
    const extra = placeNode(template, 'pressure-boundary', { x: 200, y: 80 });
    const prepared = setNodeBoundary(extra.project, extra.node, { kind: 'pipe-section', elevation: 5, pressure: 120000, pressureReference: 'absolute' });
    const changed = assignBoundarySlot(prepared, prepared.diagram!.nodes.at(-1)!, 'inlet');
    expect(changed.inlet.pressure).toBe(120000);
    expect(diagramBoundary(changed, changed.diagram!.nodes.find(({ id }) => id === inlet.id)!)?.kind).toBe('open-tank');
    expect(calculateSystem(changed).result).toBeUndefined();
    const pump = instantiatePump(pumpLibrary[0]);
    const pumped = { ...template, pumpSetup: { primary: pump, speeds: { reference: 1200 } }, pumpElevation: 2 };
    const duplicate = duplicateSelection(pumped, { type: 'node', id: originalPump.id })!.project;
    const extraPump = duplicate.diagram!.nodes.at(-1)!;
    expect(extraPump.localPump?.pump.id).not.toBe(pump.id);
    const remaining = removeDiagramItems(duplicate, new Set(), originalPump.id);
    expect(remaining.pumpSetup?.primary.id).toBe(extraPump.localPump?.pump.id);
    expect(remaining.pumpSetup?.speeds?.reference).toBe(1200);
    expect(remaining.pumpElevation).toBe(2);
    expect(parseHydraulicProject(serializeHydraulicProject(duplicate))).toBeDefined();
  });

  it.each([1, 5, 7, 12, 14, 18, 19])('agrees with the existing hydraulic reference when exercise %i is represented as a diagram', (id) => {
    const manual = exerciseProjects.find((entry) => entry.id === id)!.create();
    const closed = manual.layout === 'closed-loop';
    const first = placeNode(manual, closed ? 'pump' : manual.inlet.kind === 'closed-tank' ? 'closed-tank' : 'open-tank', { x: 80, y: 200 });
    const last = placeNode(first.project, closed ? 'junction' : manual.outlet.kind === 'closed-tank' ? 'closed-tank' : 'open-tank', { x: 450, y: 220 });
    const pipes = [{ ...manual.pipes[0], startNode: first.node.id, endNode: last.node.id }];
    if (closed) pipes.push({ ...exercisePipe('return', manual.pipes[0].diameter!, 0, 0), startNode: last.node.id, endNode: first.node.id });
    const graph: HydraulicProject = { ...last.project, inlet: manual.inlet, outlet: manual.outlet, pipes };
    expect(diagramPath(graph)).toHaveProperty('layout', manual.layout);
    expect(calculateSystem(graph).result?.head).toBeCloseTo(calculateSystem(manual).result!.head, 10);
  });

  it('imports older versions and preserves correctly remapped endpoints, fittings and active project on reload', () => {
    const legacy = createExampleProject();
    expect(parseHydraulicProject(JSON.stringify({ version: 1, project: legacy }))).toEqual(legacy);
    const origin = templates[1].create();
    const copy = duplicateProject(origin);
    expect(copy.pipes[0].id).not.toBe(origin.pipes[0].id);
    const node = copy.diagram!.nodes.find(({ kind }) => kind === 'heat-exchanger')!;
    expect(node.fittingId).not.toBe(origin.diagram!.nodes[1].fittingId);
    expect(findFitting(copy, node)?.pipe?.endNode).toBe(node.id);
    expect(calculateSystem(copy).result?.head).toBe(calculateSystem(origin).result?.head);
    const json = serializeHydraulicProject(copy);
    expect(parseHydraulicProject(json)).toEqual(JSON.parse(json).project);
    const archive = { activeId: 'copy', entries: [{ id: 'origin', project: origin }, { id: 'copy', project: copy }] };
    const saved = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key), setItem: (key: string, value: string) => saved.set(key, value) });
    try {
      expect(writeProjectLibrary(archive)).toBe(true);
      expect(readProjectLibrary()?.activeId).toBe('copy');
      expect(readProjectLibrary()?.entries).toHaveLength(2);
      expect(parseProjectLibrary(JSON.stringify({ version: 1, ...archive, activeId: 'missing' }))).toBeUndefined();
    } finally { vi.unstubAllGlobals(); }
  });
});
