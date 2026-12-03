import type { PipeSegment } from './model';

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
