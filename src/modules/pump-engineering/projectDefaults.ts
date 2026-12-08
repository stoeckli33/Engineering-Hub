import type { HydraulicProject } from './model';
import { waterAt20C } from './referenceData';

export function createProject(): HydraulicProject {
  return {
    name: 'Neues Pumpenprojekt', fluid: { ...waterAt20C }, layout: 'open-path',
    inlet: { kind: 'open-tank', elevation: 0, pressureReference: 'gauge' },
    outlet: { kind: 'open-tank', pressureReference: 'gauge' },
    pipes: [], resistance: { mode: 'sections', points: [] }, target: 'head',
  };
}
