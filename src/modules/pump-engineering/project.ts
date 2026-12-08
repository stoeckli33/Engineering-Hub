import { diagramPath } from '../../hydraulics/diagram';
import { automaticElevationDefaults } from '../../hydraulics/elevation';
import { createPipe, type HydraulicProject } from './model';
import { createLocalProjectStore } from './localProjectStore';
import { createProject } from './projectDefaults';

export { createProject } from './projectDefaults';

export function createCalculationProject(): HydraulicProject {
  return { ...createProject(), elevation: { ...automaticElevationDefaults } };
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

export function recoverCalculation(project: HydraulicProject) {
  if (!project.diagram) return project;
  const path = diagramPath(project);
  if (!path || 'issue' in path) return undefined;
  return { ...project, diagram: undefined, pipes: path.pipes, layout: path.layout,
    target: path.layout === 'closed-loop' && (project.target === 'inlet-pressure' || project.target === 'outlet-pressure') ? 'head' as const : project.target };
}

export const { setProject, useHydraulicProject } = createLocalProjectStore(
  'engineering-hub.system-calculation', createExampleProject, recoverCalculation,
);
