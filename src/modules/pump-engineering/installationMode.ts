import type { Boundary, HydraulicProject, VesselMode } from './model';

export type InstallationMode = 'closed-loop' | VesselMode;

export const installationModes: Record<InstallationMode, string> = {
  'closed-loop': 'Geschlossener Kreislauf',
  'open-tanks': 'Förderung in offenen Behältern',
  'closed-tanks': 'Förderung in geschlossenen Behältern',
};

export function installationMode(project: HydraulicProject): InstallationMode {
  if (project.layout === 'closed-loop') return 'closed-loop';
  return project.vesselMode ?? (project.inlet.kind === 'closed-tank' && project.outlet.kind === 'closed-tank'
    ? 'closed-tanks' : 'open-tanks');
}

export function targetIsAvailable(project: HydraulicProject, target: HydraulicProject['target']) {
  if (target === 'head' || target === 'loss') return true;
  if (project.layout === 'closed-loop') return false;
  const kind = target === 'inlet-pressure' ? project.inlet.kind : project.outlet.kind;
  return kind === 'closed-tank' || kind === 'pipe-section';
}

export function changeInstallationMode(project: HydraulicProject, mode: InstallationMode): HydraulicProject {
  const kind = mode === 'closed-tanks' ? 'closed-tank' : 'open-tank';
  const tank = (boundary: Boundary): Boundary => ({ ...boundary, kind });
  const updated: HydraulicProject = mode === 'closed-loop'
    ? { ...project, layout: mode }
    : { ...project, layout: 'open-path', vesselMode: mode, inlet: tank(project.inlet), outlet: tank(project.outlet) };
  return targetIsAvailable(updated, updated.target) ? updated : { ...updated, target: 'head' };
}
