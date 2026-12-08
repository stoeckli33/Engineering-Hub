import { diagramPath } from '../../../hydraulics/diagram';
import type { HydraulicProject } from '../../../hydraulics/model';
import { createLocalProjectStore } from '../localProjectStore';
import { createProject } from '../projectDefaults';

function prepare(project: HydraulicProject) {
  const path = diagramPath(project);
  return path && 'pipes' in path ? { ...project, pipes: path.pipes, layout: path.layout,
    target: path.layout === 'closed-loop' && (project.target === 'inlet-pressure' || project.target === 'outlet-pressure') ? 'head' as const : project.target } : project;
}

export const { setProject, useProjectLibrary, addProject, openProject, deleteProject } = createLocalProjectStore(
  'engineering-hub.plant-design', () => ({ ...createProject(), diagram: { nodes: [] } }),
  (project) => project.diagram ? project : undefined, prepare,
);
