import { useSyncExternalStore } from 'react';
import { createPipe, newId, type HydraulicProject } from './model';
import { waterAt20C } from './referenceData';
import { readHydraulicProject } from './projectStorage';
import { diagramPath } from '../../hydraulics/diagram';
import { readProjectLibrary, writeProjectLibrary, type ProjectLibrary } from '../../hydraulics/projectLibrary';

export function createProject(): HydraulicProject {
  return {
    name: 'Neues Pumpenprojekt', fluid: { ...waterAt20C }, layout: 'open-path',
    inlet: { kind: 'open-tank', elevation: 0, pressureReference: 'gauge' },
    outlet: { kind: 'open-tank', pressureReference: 'gauge' },
    pipes: [], resistance: { mode: 'sections', points: [] }, target: 'head',
  };
}

export function createExampleProject(): HydraulicProject {
  return {
    ...createProject(), name: 'Beispiel Rohrreibung', flow: Math.PI * 0.1 ** 2 / 2, layout: 'closed-loop',
    pipes: [{
      ...createPipe(), name: '50 m gerades Rohr', startNode: 'A', endNode: 'A', length: 50,
      diameter: 0.1, frictionMode: 'manual', frictionFactor: 0.025,
    }],
  };
}

function withTopology(project: HydraulicProject) {
  const path = diagramPath(project);
  return path && 'pipes' in path ? { ...project, pipes: path.pipes, layout: path.layout,
    target: path.layout === 'closed-loop' && (project.target === 'inlet-pressure' || project.target === 'outlet-pressure') ? 'head' as const : project.target } : project;
}

const firstProject = { id: newId(), project: withTopology(readHydraulicProject() ?? createExampleProject()) };
const savedLibrary = readProjectLibrary();
let library = savedLibrary ? { ...savedLibrary, entries: savedLibrary.entries.map((entry) => ({ ...entry, project: withTopology(entry.project) })) }
  : { activeId: firstProject.id, entries: [firstProject] };
let persisted = true;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function currentProject() {
  return library.entries.find(({ id }) => id === library.activeId)!.project;
}

function updateLibrary(next: ProjectLibrary) {
  library = next;
  persisted = writeProjectLibrary(next);
  listeners.forEach((listener) => listener());
}

export function setProject(next: HydraulicProject) {
  const project = withTopology(next);
  updateLibrary({ ...library, entries: library.entries.map((entry) => entry.id === library.activeId ? { ...entry, project } : entry) });
}

export function addProject(project: HydraulicProject) {
  const id = newId();
  updateLibrary({ activeId: id, entries: [...library.entries, { id, project: withTopology(project) }] });
}

export function openProject(id: string) {
  if (library.entries.some((entry) => entry.id === id)) updateLibrary({ ...library, activeId: id });
}

export function deleteProject(id: string) {
  const entries = library.entries.filter((entry) => entry.id !== id);
  if (!entries.length) entries.push({ id: newId(), project: createProject() });
  updateLibrary({ entries, activeId: library.activeId === id ? entries[0].id : library.activeId });
}

export function useProjectLibrary() {
  const state = useSyncExternalStore(subscribe, () => library, () => library);
  return { ...state, persisted };
}

export function useHydraulicProject() {
  return useSyncExternalStore(subscribe, currentProject, currentProject);
}
