import type { CategoryEntry } from '../../../app/toolRegistryTypes';
import { plantDesignPath, plantEditorPath, plantProjectsPath } from '../paths';
import { DesignEditorPage } from './EditorPage';
import { DesignProjectsPage } from './ProjectsPage';
import './design-layout.css';

export const plantDesign: CategoryEntry = {
  kind: 'category', id: 'plant-design', category: 'pump-engineering', path: plantDesignPath,
  title: 'Anlagenauslegung', description: 'Anlagenprojekte, Vorlagen und hydraulischer 2D-Editor.', icon: '⌗',
  searchTerms: ['Hydraulikschema', 'PIPEBRAIN', 'Rohrnetz'],
  children: [
    { kind: 'tool', id: 'design-projects', category: 'plant-design', path: plantProjectsPath, status: 'available', module: DesignProjectsPage,
      title: 'Anlagenprojekte', description: 'Projekte erstellen, öffnen, importieren und als JSON exportieren.', icon: '▤',
      searchTerms: ['Neues Anlagenprojekt', 'Gespeicherte Projekte', 'Anlagenvorlagen'] },
    { kind: 'tool', id: 'design-editor', category: 'plant-design', path: plantEditorPath, status: 'available', module: DesignEditorPage,
      title: 'Grafischer Anlageneditor', description: 'Komponenten platzieren, Rohrleitungen verbinden und hydraulisch berechnen.', icon: '⌗',
      searchTerms: ['Anlagenschema', 'Pumpe', 'Rohrleitung', 'Fangraster', 'Wärmetauscher', 'Armaturen', 'Komponentenbibliothek'] },
  ],
};
