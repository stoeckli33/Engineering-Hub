import { useState } from 'react';
import { Button } from '../../components/Button';
import { SelectField } from '../../components/FormFields';
import { DataTable } from '../../components/ToolContent';
import { exerciseProjects, exerciseSource } from './exerciseProjects';
import { calculateSystem } from './hydraulics';
import type { HydraulicProject } from './model';
import { formatNumber as fmt } from './units';

export function ExercisePanel({ onLoad }: { onLoad: (project: HydraulicProject) => void }) {
  const [id, setId] = useState(exerciseProjects[0].id);
  const [pending, setPending] = useState(false);
  const entry = exerciseProjects.find((item) => item.id === id)!;
  const result = calculateSystem(entry.create()).result;
  const deviation = result && Math.abs(result.head - entry.expected);

  return (
    <details className="pump-disclosure"><summary>Übungsaufgaben und Referenzberechnungen</summary>
      <div className="pump-stack">
        <SelectField label="Referenzaufgabe" value={id} onChange={(event) => { setId(Number(event.currentTarget.value)); setPending(false); }}>
          {exerciseProjects.map((item) => <option key={item.id} value={item.id}>{item.id} · {item.title}</option>)}
        </SelectField>
        <p>{entry.given}</p>
        <p>Priorität {entry.priority} · {entry.part} · {exerciseSource}, PDF-S. {entry.pages}</p>
        <DataTable caption="Soll-Ist-Vergleich mit den Übungsdaten">
          <thead><tr><th>Referenz</th><th>Berechnet</th><th>Absolut</th><th>Relativ</th><th>Status</th></tr></thead>
          <tbody><tr><td>{fmt(entry.expected)} m</td><td>{result ? `${fmt(result.head)} m` : '–'}</td><td>{deviation === undefined ? '–' : `${fmt(deviation)} m`}</td>
            <td>{deviation === undefined || entry.expected === 0 ? '–' : `${fmt(deviation / Math.abs(entry.expected) * 100)} %`}</td>
            <td>{deviation === undefined ? 'Nicht prüfbar' : deviation <= entry.tolerance ? entry.approximate ? 'Bestanden mit Näherung' : 'Bestanden' : 'Fehlgeschlagen'}</td></tr></tbody>
        </DataTable>
        {pending ? <div className="pump-stack"><p>Die aktuellen Eingaben werden durch die Übungsdaten ersetzt.</p><div className="pump-actions">
          <Button onClick={() => { onLoad(entry.create()); setPending(false); }}>Eingaben ersetzen</Button>
          <Button variant="secondary" onClick={() => setPending(false)}>Abbrechen</Button>
        </div></div> : <div><Button variant="secondary" onClick={() => setPending(true)}>Übungsdaten übernehmen</Button></div>}
      </div>
    </details>
  );
}
