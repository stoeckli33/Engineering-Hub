import { useSyncExternalStore } from 'react';
import { newId, type HydraulicProject } from '../../hydraulics/model';
import { readProjectLibrary, writeProjectLibrary, type ProjectLibrary } from '../../hydraulics/projectLibrary';
import { readHydraulicProject } from '../../hydraulics/projectStorage';

export function createLocalProjectStore(storageKey: string, initial: () => HydraulicProject,
  recover: (project: HydraulicProject) => HydraulicProject | undefined, prepare: (project: HydraulicProject) => HydraulicProject = (project) => project) {
  const saved = readProjectLibrary(storageKey);
  const original = !saved ? readProjectLibrary() : undefined;
  const standalone = !saved && !original ? readHydraulicProject() : undefined;
  const legacy = original ?? (standalone ? { activeId: 'legacy', entries: [{ id: 'legacy', project: standalone }] } : undefined);
  const entries = legacy?.entries.flatMap(({ id, project }) => {
    const recovered = recover(project);
    return recovered ? [{ id, project: prepare(recovered) }] : [];
  });
  const fallback = { id: newId(), project: initial() };
  let library = saved ?? (entries?.length ? { activeId: entries.find(({ id }) => id === legacy?.activeId)?.id ?? entries[0].id, entries }
    : { activeId: fallback.id, entries: [fallback] });
  let persisted = saved || !entries?.length ? true : writeProjectLibrary(library, storageKey);
  const listeners = new Set<() => void>();

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }

  function update(next: ProjectLibrary) {
    library = next;
    persisted = writeProjectLibrary(next, storageKey);
    listeners.forEach((listener) => listener());
  }

  return {
    setProject(next: HydraulicProject) {
      const project = prepare(next);
      update({ ...library, entries: library.entries.map((entry) => entry.id === library.activeId ? { ...entry, project } : entry) });
    },
    addProject(next: HydraulicProject) {
      const id = newId();
      update({ activeId: id, entries: [...library.entries, { id, project: prepare(next) }] });
    },
    openProject(id: string) {
      if (library.entries.some((entry) => entry.id === id)) update({ ...library, activeId: id });
    },
    deleteProject(id: string) {
      const entries = library.entries.filter((entry) => entry.id !== id);
      if (!entries.length) entries.push({ id: newId(), project: initial() });
      update({ entries, activeId: library.activeId === id ? entries[0].id : library.activeId });
    },
    useProjectLibrary() {
      const state = useSyncExternalStore(subscribe, () => library, () => library);
      return { ...state, persisted };
    },
    useHydraulicProject() {
      const current = () => library.entries.find(({ id }) => id === library.activeId)!.project;
      return useSyncExternalStore(subscribe, current, current);
    },
  };
}
