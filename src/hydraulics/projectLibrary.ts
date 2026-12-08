import { newId, type HydraulicProject, type HydraulicPump, type PipeSegment } from './model';
import { finiteJson, parseHydraulicProject } from './projectStorage';

export interface SavedProject { id: string; project: HydraulicProject }
export interface ProjectLibrary { activeId: string; entries: SavedProject[] }
const key = 'engineering-hub.hydraulic-library';

export function parseProjectLibrary(json: string): ProjectLibrary | undefined {
  try {
    const value = JSON.parse(json);
    if (value?.version !== 1 || typeof value.activeId !== 'string' || !Array.isArray(value.entries)) return;
    const entries: SavedProject[] = [];
    for (const item of value.entries) {
      if (typeof item?.id !== 'string' || !item.id || entries.some(({ id }) => item.id === id)) return;
      const project = parseHydraulicProject(JSON.stringify({ version: 2, project: item.project }));
      if (!project) return;
      entries.push({ id: item.id, project });
    }
    if (entries.some(({ id }) => id === value.activeId)) return { activeId: value.activeId, entries };
  } catch { return undefined; }
}

export function readProjectLibrary(storageKey = key) {
  try {
    const json = globalThis.localStorage?.getItem(storageKey);
    return json ? parseProjectLibrary(json) : undefined;
  } catch { return undefined; }
}

export function writeProjectLibrary(library: ProjectLibrary, storageKey = key) {
  try {
    if (!globalThis.localStorage) return false;
    globalThis.localStorage.setItem(storageKey, JSON.stringify({ version: 1, ...library }, finiteJson));
    return true;
  } catch { return false; }
}

export function duplicateProject(project: HydraulicProject): HydraulicProject {
  const ids = new Map<string, string>();
  function copyId(id: string) {
    if (!ids.has(id)) ids.set(id, newId());
    return ids.get(id)!;
  }
  const nodes = new Set(project.diagram?.nodes.map(({ id }) => id));
  const pipeCopy = (pipe: PipeSegment) => ({ ...pipe, id: copyId(pipe.id),
    startNode: nodes.has(pipe.startNode) ? copyId(pipe.startNode) : pipe.startNode,
    endNode: nodes.has(pipe.endNode) ? copyId(pipe.endNode) : pipe.endNode,
    fittings: pipe.fittings.map((fitting) => ({ ...fitting, id: copyId(fitting.id) })) });
  const copy = structuredClone(project);
  const { diagram, parallelSetup, pumpSetup } = copy;
  const pumpCopy = (pump: HydraulicPump) => ({ id: copyId(pump.id), curve: pump.curve.map((row) => ({ ...row, id: copyId(row.id) })) });
  return { ...copy, name: `${project.name} (Kopie)`, pipes: copy.pipes.map(pipeCopy),
    pumpSetup: pumpSetup && { ...pumpSetup, primary: pumpCopy(pumpSetup.primary), secondary: pumpSetup.secondary && pumpCopy(pumpSetup.secondary) },
    resistance: { ...copy.resistance, points: copy.resistance.points.map((point) => ({ ...point, id: point.id ? copyId(point.id) : undefined })) },
    diagram: diagram && { nodes: diagram.nodes.map((node) => ({ ...node, id: copyId(node.id),
      fittingId: node.fittingId ? copyId(node.fittingId) : undefined,
      draftFitting: node.draftFitting && { ...node.draftFitting, id: copyId(node.draftFitting.id) },
      localPump: node.localPump && { ...node.localPump, pump: pumpCopy(node.localPump.pump) },
    })), bypassIds: diagram.bypassIds?.map(copyId) },
    parallelSetup: parallelSetup && { ...parallelSetup, branches: parallelSetup.branches.map((branch) => ({ ...branch, id: copyId(branch.id), pipes: branch.pipes.map(pipeCopy) })) } };
}
