import { useSyncExternalStore } from 'react';
import { createPipe, type HydraulicProject } from './model';
import { waterAt20C } from './referenceData';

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

let project = createExampleProject();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function currentProject() {
  return project;
}

export function setProject(next: HydraulicProject) {
  project = next;
  listeners.forEach((listener) => listener());
}

export function useHydraulicProject() {
  return useSyncExternalStore(subscribe, currentProject, currentProject);
}
