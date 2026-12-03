import { useId, useState } from 'react';
import { Button } from '../../components/Button';
import { InputField, InputSection, SelectField } from '../../components/FormFields';
import { DataTable } from '../../components/ToolContent';
import { createPipe, newId, type LossElement, type LossKind, type PipeSegment } from './model';
import { createFitting, lossCatalog } from './referenceData';
import { QuantityField } from './QuantityField';
import { formatNumber, units } from './units';
import { useValidationFields } from './validationFields';

const sideLabels = {
  suction: 'Saugseite',
  discharge: 'Druckseite',
  intermediate: 'Zwischenleitung',
} satisfies Record<PipeSegment['side'], string>;

const methodLabels = {
  zeta: 'Verlustbeiwert ζ',
  pressure: 'Vorgegebener Druckverlust Δpᵥ',
  head: 'Vorgegebene Verlusthöhe Hᵥ',
  coefficient: 'Quadratischer Widerstandskoeffizient K',
  diffuser: 'Diffusorgütegrad η',
} satisfies Record<LossElement['method'], string>;

const methodUnits = {
  zeta: units.number,
  pressure: units.pressure,
  head: units.length,
  coefficient: units.quadratic,
  diffuser: units.percent,
} satisfies Record<LossElement['method'], typeof units.number>;

const millimetresFirst = [...units.length].reverse();

interface FittingFieldsProps {
  fitting: LossElement;
  onChange: (fitting: LossElement) => void;
}

function FittingFields({ fitting, onChange }: FittingFieldsProps) {
  const field = `fitting.${fitting.id}`;
  const catalogEntry = lossCatalog.find((item) => item.id === fitting.kind);

  function changeValue(value: number | undefined) {
    const changedCatalogValue = catalogEntry?.source === fitting.source && value !== catalogEntry?.zeta;
    onChange({ ...fitting, value, source: changedCatalogValue ? '' : fitting.source });
  }

  return (
    <InputSection title={fitting.name || 'Verlustelement'}>
      <InputField label="Bezeichnung des Verlustelements" value={fitting.name} onChange={(event) => onChange({ ...fitting, name: event.currentTarget.value })} />
      <InputField label="Verlustelement aktiviert" type="checkbox" checked={fitting.enabled} onChange={(event) => onChange({ ...fitting, enabled: event.currentTarget.checked })} />
      <QuantityField label="Anzahl" field={`${field}.count`} value={fitting.count} onValue={(count) => onChange({ ...fitting, count })} />
      <SelectField
        label="Verlustansatz"
        value={fitting.method}
        onChange={(event) => onChange({
          ...fitting,
          method: event.currentTarget.value as LossElement['method'],
          value: undefined,
          source: '',
        })}
      >
        {Object.entries(methodLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </SelectField>
      <QuantityField key={fitting.method} label={methodLabels[fitting.method]} field={`${field}.value`} value={fitting.value} units={methodUnits[fitting.method]} onValue={changeValue} />
      <InputField label="Quelle des Verlustwerts" placeholder="Zum Beispiel Datenblatt oder eigene Messung" value={fitting.source} onChange={(event) => onChange({ ...fitting, source: event.currentTarget.value })} />
      <SelectField label="Bezug der Geschwindigkeit" value={fitting.reference} onChange={(event) => onChange({ ...fitting, reference: event.currentTarget.value as LossElement['reference'], referenceSize: undefined })}>
        <option value="pipe">Innendurchmesser dieses Abschnitts</option>
        <option value="diameter">Eigener Bezugsdurchmesser</option>
        <option value="area">Eigener Bezugsquerschnitt</option>
      </SelectField>
      {fitting.reference === 'diameter' && (
        <QuantityField label="Bezugsdurchmesser" field={`${field}.referenceSize`} value={fitting.referenceSize} units={millimetresFirst} onValue={(referenceSize) => onChange({ ...fitting, referenceSize })} />
      )}
      {fitting.reference === 'area' && (
        <QuantityField label="Bezugsquerschnitt" field={`${field}.referenceSize`} value={fitting.referenceSize} units={units.area} onValue={(referenceSize) => onChange({ ...fitting, referenceSize })} />
      )}
      {fitting.method === 'diffuser' && (
        <QuantityField label="Diffusor-Austrittsquerschnitt" field={`${field}.outletArea`} value={fitting.outletArea} units={units.area} onValue={(outletArea) => onChange({ ...fitting, outletArea })} />
      )}
    </InputSection>
  );
}

interface FittingEditorProps {
  fittings: LossElement[];
  onChange: (fittings: LossElement[]) => void;
}

function FittingEditor({ fittings, onChange }: FittingEditorProps) {
  const validation = useValidationFields();
  const [kind, setKind] = useState<LossKind>('custom');
  const [addedId, setAddedId] = useState<string>();

  return (
    <div className="pump-stack">
      <h3>Einbauten und Einzelverluste</h3>
      <div className="pump-actions">
        <SelectField label="Bauteil aus dem Katalog" value={kind} onChange={(event) => setKind(event.currentTarget.value as LossKind)}>
          {lossCatalog.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </SelectField>
        <Button variant="secondary" onClick={() => {
          const fitting = createFitting(kind);
          setAddedId(fitting.id);
          onChange([...fittings, fitting]);
        }}>Einbau hinzufügen</Button>
      </div>
      {fittings.map((fitting, index) => (
        <details className="pump-disclosure" key={fitting.id} open={fitting.id === addedId || validation.has(`fitting.${fitting.id}.`) || undefined}>
          <summary>{fitting.name || `Einbau ${index + 1}`} · {validation.has(`fitting.${fitting.id}.`) ? 'Eingabe prüfen' : fitting.enabled ? 'aktiv' : 'deaktiviert'}</summary>
          <div className="pump-stack">
            <FittingFields fitting={fitting} onChange={(next) => onChange(fittings.map((item) => item.id === fitting.id ? next : item))} />
            <div className="pump-actions">
              <Button variant="secondary" onClick={() => onChange(fittings.filter((item) => item.id !== fitting.id))} aria-label={`${fitting.name || `Einbau ${index + 1}`} entfernen`}>Einbau entfernen</Button>
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}

function PipeFields({ pipe, onChange }: { pipe: PipeSegment; onChange: (pipe: PipeSegment) => void }) {
  const field = `pipe.${pipe.id}`;
  return (
    <div className="pump-stack">
      <InputSection title={pipe.name || 'Rohrleitungsabschnitt'}>
        <InputField label="Name des Rohrabschnitts" value={pipe.name} onChange={(event) => onChange({ ...pipe, name: event.currentTarget.value })} />
        <InputField label="Rohrabschnitt aktiviert" type="checkbox" checked={pipe.enabled} onChange={(event) => onChange({ ...pipe, enabled: event.currentTarget.checked })} />
        <SelectField label="Anlagenseite" value={pipe.side} onChange={(event) => onChange({ ...pipe, side: event.currentTarget.value as PipeSegment['side'] })}>
          {Object.entries(sideLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </SelectField>
        <InputField label="Startknoten" description="Knoten und Zwischenhöhen dokumentieren den Strang. Die Reihenfolge der Tabelle bestimmt die Serie." value={pipe.startNode} onChange={(event) => onChange({ ...pipe, startNode: event.currentTarget.value })} />
        <InputField label="Endknoten" value={pipe.endNode} onChange={(event) => onChange({ ...pipe, endNode: event.currentTarget.value })} />
        <QuantityField label="Rohrleitungslänge L" field={`${field}.length`} value={pipe.length} units={units.length} onValue={(length) => onChange({ ...pipe, length })} />
        <QuantityField label="Rohrinnendurchmesser D" field={`${field}.diameter`} value={pipe.diameter} units={millimetresFirst} onValue={(diameter) => onChange({ ...pipe, diameter })} />
        <InputField label="Material" value={pipe.material} onChange={(event) => onChange({ ...pipe, material: event.currentTarget.value })} />
        <QuantityField label="Geodätische Anfangshöhe" value={pipe.startElevation} units={units.length} onValue={(startElevation) => onChange({ ...pipe, startElevation })} />
        <QuantityField label="Geodätische Endhöhe" value={pipe.endElevation} units={units.length} onValue={(endElevation) => onChange({ ...pipe, endElevation })} />
        <SelectField label="Darcy-Rohrreibungsbeiwert λ" value={pipe.frictionMode} onChange={(event) => onChange({ ...pipe, frictionMode: event.currentTarget.value as PipeSegment['frictionMode'] })}>
          <option value="auto">Automatisch aus Reynolds-Zahl und Rauheit</option>
          <option value="manual">Manuell eingeben</option>
        </SelectField>
        {pipe.frictionMode === 'auto' ? (
          <QuantityField label="Absolute Rohrrauheit k" field={`${field}.roughness`} value={pipe.roughness} units={millimetresFirst} onValue={(roughness) => onChange({ ...pipe, roughness })} />
        ) : (
          <QuantityField label="Rohrreibungsbeiwert λ" field={`${field}.frictionFactor`} value={pipe.frictionFactor} onValue={(frictionFactor) => onChange({ ...pipe, frictionFactor })} />
        )}
      </InputSection>
      <FittingEditor fittings={pipe.fittings} onChange={(fittings) => onChange({ ...pipe, fittings })} />
    </div>
  );
}

export function PipeEditor({ pipes, onChange }: { pipes: PipeSegment[]; onChange: (pipes: PipeSegment[]) => void }) {
  const validation = useValidationFields();
  const editorId = useId();
  const [editingId, setEditingId] = useState<string>();
  const selectedIndex = pipes.findIndex((pipe) => pipe.id === editingId);
  const selected = pipes[selectedIndex];

  function move(offset: number) {
    const target = selectedIndex + offset;
    if (selectedIndex < 0 || target < 0 || target >= pipes.length) return;

    const ordered = [...pipes];
    [ordered[selectedIndex], ordered[target]] = [ordered[target], ordered[selectedIndex]];
    onChange(ordered);
  }

  return (
    <div className="pump-stack">
      {pipes.length > 0 && (
        <DataTable caption="Rohrleitungsabschnitte in Strömungsrichtung">
          <thead><tr><th scope="col">Abschnitt</th><th scope="col">Anlagenseite</th><th scope="col">Knoten</th><th scope="col">L (m)</th><th scope="col">D (mm)</th><th scope="col">Status</th><th scope="col">Bearbeitung</th></tr></thead>
          <tbody>
            {pipes.map((pipe, index) => (
              <tr key={pipe.id}>
                <th scope="row">{index + 1}. {pipe.name || 'Rohrabschnitt'}</th>
                <td>{sideLabels[pipe.side]}</td>
                <td>{pipe.startNode || '–'} → {pipe.endNode || '–'}</td>
                <td>{pipe.length !== undefined && Number.isFinite(pipe.length) ? formatNumber(pipe.length) : '–'}</td>
                <td>{pipe.diameter !== undefined && Number.isFinite(pipe.diameter) ? formatNumber(pipe.diameter * 1000) : '–'}</td>
                <td>{validation.has(`pipe.${pipe.id}.`) || pipe.fittings.some(({ id }) => validation.has(`fitting.${id}.`))
                  ? <span className="pump-field-state">Eingabe prüfen</span> : pipe.enabled ? 'Aktiv' : 'Deaktiviert'}</td>
                <td>
                  <Button
                    variant="secondary"
                    aria-label={`${pipe.name || `Abschnitt ${index + 1}`} ${editingId === pipe.id ? 'schliessen' : 'bearbeiten'}`}
                    aria-expanded={editingId === pipe.id}
                    aria-controls={editingId === pipe.id ? editorId : undefined}
                    onClick={() => setEditingId(editingId === pipe.id ? undefined : pipe.id)}
                  >{editingId === pipe.id ? 'Schliessen' : 'Bearbeiten'}</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <div className="pump-actions">
        <Button onClick={() => {
          const pipe = createPipe();
          pipe.name = `Rohrleitung ${pipes.length + 1}`;
          pipe.startNode = pipes.at(-1)?.endNode ?? '';
          setEditingId(pipe.id);
          onChange([...pipes, pipe]);
        }}>Rohrabschnitt hinzufügen</Button>
      </div>
      {selected && (
        <div className="pump-stack" id={editorId}>
          <div className="pump-actions">
            <Button variant="secondary" disabled={selectedIndex === 0} onClick={() => move(-1)}>Nach oben</Button>
            <Button variant="secondary" disabled={selectedIndex === pipes.length - 1} onClick={() => move(1)}>Nach unten</Button>
            <Button variant="secondary" onClick={() => {
              const copy = { ...selected, id: newId(), name: `${selected.name || 'Rohrleitung'} (Kopie)`, fittings: selected.fittings.map((fitting) => ({ ...fitting, id: newId() })) };
              setEditingId(copy.id);
              onChange([...pipes.slice(0, selectedIndex + 1), copy, ...pipes.slice(selectedIndex + 1)]);
            }}>Duplizieren</Button>
            <Button variant="secondary" onClick={() => {
              setEditingId(undefined);
              onChange(pipes.filter((pipe) => pipe.id !== selected.id));
            }}>Abschnitt entfernen</Button>
          </div>
          <PipeFields key={selected.id} pipe={selected} onChange={(next) => onChange(pipes.map((pipe) => pipe.id === selected.id ? next : pipe))} />
        </div>
      )}
    </div>
  );
}
