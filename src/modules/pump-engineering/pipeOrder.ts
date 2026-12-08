import { effectivePipeElevationChange } from '../../hydraulics/elevation';
import { hasBranchingConnections } from './hydraulics';
import { newId, type PipeSegment } from './model';

export function positionPipe(pipes: PipeSegment[], id: string, side: PipeSegment['side'], beforeId?: string) {
  const pipe = pipes.find((item) => item.id === id);
  if (!pipe || id === beforeId) return pipes;

  const rest = pipes.filter((item) => item.id !== id);
  const suction = rest.filter((item) => item.side === 'suction');
  const downstream = rest.filter((item) => item.side !== 'suction');
  const destination = side === 'suction' ? suction : downstream;
  const index = destination.findIndex((item) => item.id === beforeId);
  destination.splice(index < 0 ? destination.length : index, 0, { ...pipe, side });
  return [...suction, ...downstream];
}

export function duplicatePipe(pipe: PipeSegment): PipeSegment {
  const copy = structuredClone(pipe);
  return {
    ...copy,
    id: newId(),
    name: `${pipe.name || 'Rohrleitung'} (Kopie)`,
    startNode: '',
    endNode: '',
    startElevation: undefined,
    endElevation: undefined,
    elevationChange: effectivePipeElevationChange(pipe),
    fittings: copy.fittings.map((fitting) => ({ ...fitting, id: newId() })),
  };
}

export function pipeOrderConflicts(pipes: readonly PipeSegment[]) {
  const conflicts = new Set<string>();
  const active = pipes.filter(({ enabled }) => enabled);
  if (hasBranchingConnections(active)) return conflicts;
  for (const [index, pipe] of active.entries()) {
    const previous = active[index - 1];
    if (!previous || (pipe.side === 'suction') !== (previous.side === 'suction')) continue;
    const expected = previous.endNode.trim();
    const actual = pipe.startNode.trim();
    if (expected && actual && expected !== actual) {
      conflicts.add(previous.id);
      conflicts.add(pipe.id);
    }
  }
  return conflicts;
}
