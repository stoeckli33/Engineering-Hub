import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { ToolModuleProps } from '../../../app/toolRegistryTypes';
import { Button } from '../../../components/Button';
import { InputField } from '../../../components/FormFields';
import { DataTable } from '../../../components/ToolContent';
import { duplicateProject } from '../../../hydraulics/projectLibrary';
import { parseHydraulicProject, serializeHydraulicProject } from '../../../hydraulics/projectStorage';
import { ToolPage } from '../../../pages/ToolPage';
import { plantEditorPath, systemCalculationPath } from '../paths';
import { addProject, createProject, deleteProject, openProject, setProject, useProjectLibrary } from '../project';
import { templates } from './diagramEditing';

function exportProject(project: ReturnType<typeof createProject>) {
  const url = URL.createObjectURL(new Blob([serializeHydraulicProject(project)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${project.name.trim().replace(/[^a-zA-Z0-9äöüÄÖÜ_-]+/g, '-').replace(/^-+|-+$/g, '') || 'anlagenprojekt'}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DesignProjectsPage({ tool }: ToolModuleProps) {
  const navigate = useNavigate();
  const { activeId, entries, persisted } = useProjectLibrary();
  const project = entries.find(({ id }) => id === activeId)!.project;
  const [name, setName] = useState('');
  const [remove, setRemove] = useState<string>();
  const [message, setMessage] = useState('');

  return <ToolPage title={tool.title} description={tool.description} className="plant-design pump-workspace">
    <section className="tool-section pump-stack" aria-labelledby="design-new-project">
      <h2 id="design-new-project" className="tool-section-title">Neues Anlagenprojekt</h2>
      <form className="plant-design-field-action" onSubmit={(event) => {
        event.preventDefault();
        addProject({ ...createProject(), name: name.trim() || 'Neues Anlagenprojekt', diagram: { nodes: [] } });
        navigate(plantEditorPath);
      }}>
        <InputField label="Name des neuen Projekts" placeholder="Neues Anlagenprojekt" value={name} onChange={(event) => setName(event.currentTarget.value)} />
        <Button type="submit">Projekt erstellen</Button>
      </form>
    </section>
    <section className="tool-section pump-stack" aria-labelledby="design-saved-projects">
      <h2 id="design-saved-projects" className="tool-section-title">Gespeicherte Projekte</h2>
      <p className="field-description" role="status">{persisted ? 'Änderungen werden automatisch auf diesem Gerät gespeichert.' : 'Der Browser konnte die Änderungen nicht dauerhaft speichern. Exportiere das Projekt als JSON.'}</p>
      <div className="plant-design-field-action">
        <InputField key={activeId} label="Aktiver Projektname" value={project.name} onChange={(event) => setProject({ ...project, name: event.currentTarget.value })} />
        <Button variant="secondary" onClick={() => exportProject(project)}>Aktives Projekt exportieren</Button>
      </div>
      <DataTable caption="Lokal verfügbare Anlagenprojekte">
        <thead><tr><th scope="col">Projekt</th><th scope="col">Rohrleitungen</th><th scope="col">Aktionen</th></tr></thead>
        <tbody>{entries.map((entry) => <tr key={entry.id}>
          <th scope="row">{entry.project.name || 'Projekt ohne Namen'}{entry.id === activeId && <span className="field-description"> · aktiv</span>}</th>
          <td>{entry.project.pipes.length}</td>
          <td><div className="pump-actions">
            <Button variant="secondary" onClick={() => { openProject(entry.id); navigate(plantEditorPath); }}>Im Editor öffnen</Button>
            <Button variant="secondary" onClick={() => { openProject(entry.id); navigate(systemCalculationPath); }}>In Berechnung öffnen</Button>
            <Button variant="secondary" onClick={() => { addProject(duplicateProject(entry.project)); setRemove(undefined); }}>Duplizieren</Button>
            <Button variant="secondary" onClick={() => setRemove(entry.id)}>Löschen</Button>
          </div>
          {remove === entry.id && <div className="pump-stack">
            <p>«{entry.project.name || 'Projekt ohne Namen'}» von diesem Gerät löschen?</p>
            <div className="pump-actions">
              <Button onClick={() => { deleteProject(entry.id); setRemove(undefined); }}>Projekt löschen</Button>
              <Button variant="secondary" onClick={() => setRemove(undefined)}>Abbrechen</Button>
            </div>
          </div>}</td>
        </tr>)}</tbody>
      </DataTable>
      <InputField label="Projekt als JSON importieren" type="file" accept="application/json,.json" onChange={async (event) => {
        const field = event.currentTarget;
        const file = field.files?.[0];
        if (!file) return;
        field.value = '';
        try {
          const imported = parseHydraulicProject(await file.text());
          if (!imported) { setMessage('Diese Datei enthält kein unterstütztes Anlagenprojekt.'); return; }
          addProject(imported);
          setMessage(`«${imported.name || 'Projekt ohne Namen'}» als separates Projekt importiert.`);
        } catch { setMessage('Die Projektdatei konnte nicht gelesen werden.'); }
      }} />
      {message && <p role="status">{message}</p>}
    </section>
    <section className="tool-section pump-stack" aria-labelledby="design-templates">
      <h2 id="design-templates" className="tool-section-title">Anlagenvorlagen</h2>
      <div className="overview-grid plant-design-templates">{templates.map((template) => <article className="overview-card" key={template.id}>
        <div><h3>{template.title}</h3><p>{template.description}</p></div>
        <Button variant="secondary" onClick={() => { addProject(template.create()); navigate(plantEditorPath); }}>Vorlage öffnen</Button>
      </article>)}</div>
    </section>
    <Link to={plantEditorPath}>Zum grafischen Anlageneditor</Link>
  </ToolPage>;
}
