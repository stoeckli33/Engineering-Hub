import { Button } from '../../components/Button';
import { FormulaPanel } from '../../components/FormulaPanel';
import { SelectField } from '../../components/FormFields';
import type { SystemResult } from './hydraulics';
import { InstallationVisual } from './InstallationVisuals';
import { isLumpedSuctionActive, newId, type HydraulicProject, type ResistancePoint } from './model';
import { PipeEditor } from './PipeEditor';
import { PumpFieldRow } from './PumpFieldRow';
import { QuantityField } from './QuantityField';
import { resistanceFormulas } from './resistanceFormulas';
import { units } from './units';
import { useValidationFields } from './validationFields';

type Resistance = HydraulicProject['resistance'];

export function ResistanceEditor({ resistance, onChange }: { resistance: Resistance; onChange: (resistance: Resistance) => void }) {
  const validation = useValidationFields();
  function setPoint(index: number, values: Partial<ResistancePoint>) {
    onChange({ ...resistance, points: resistance.points.map((point, position) => position === index ? { ...point, ...values } : point) });
  }

  return (
    <div className="pump-stack">
      <SelectField label="Verlustberechnung" error={validation.error('resistance.mode')} value={resistance.mode} onChange={(event) => onChange({ ...resistance, mode: event.currentTarget.value as Resistance['mode'] })}>
        <option value="sections">Rohrabschnitte, Armaturen und Formstücke</option>
        <option value="quadratic">Widerstandskoeffizient K</option>
        <option value="table">Verlustkennlinie aus Tabelle</option>
      </SelectField>
      {resistance.mode === 'quadratic' && (
        <PumpFieldRow fields={['resistance.coefficient']}>
          <QuantityField label="Widerstandskoeffizient K" field="resistance.coefficient" description="Hᵥ = K·Q² bei konstantem quadratischem Widerstand." value={resistance.coefficient} units={units.quadratic} onValue={(coefficient) => onChange({ ...resistance, coefficient })} />
        </PumpFieldRow>
      )}
      {resistance.mode !== 'sections' && <p>Dieses Modell liefert die gesamte Verlusthöhe Hᵥ. Geodätische Höhe, Druck und Geschwindigkeit an den Bilanzgrenzen werden separat berücksichtigt.</p>}
      {resistance.mode === 'table' && (
        <div className="pump-stack">
          <p>Gib mindestens zwei Stützstellen ein. Zwischen den Stützstellen wird linear interpoliert.</p>
          {resistance.points.map(({ id, flow, head }, index) => (
            <PumpFieldRow key={id ?? index} fields={[`point.${id ?? index}.flow`, `point.${id ?? index}.head`]}>
              <QuantityField label={`Volumenstrom Q, Punkt ${index + 1}`} field={`point.${id ?? index}.flow`} value={flow} units={units.flow} onValue={(value) => setPoint(index, { flow: value })} />
              <QuantityField label={`Verlusthöhe Hᵥ, Punkt ${index + 1}`} field={`point.${id ?? index}.head`} value={head} units={units.length} onValue={(value) => setPoint(index, { head: value })} />
              <div className="pump-form-action">
                <Button variant="secondary" onClick={() => onChange({ ...resistance, points: resistance.points.filter((_, position) => index !== position) })}>Punkt {index + 1} entfernen</Button>
              </div>
            </PumpFieldRow>
          ))}
          <div className="pump-actions">
            <Button variant="secondary" onClick={() => onChange({ ...resistance, points: [...resistance.points, { id: newId() }] })}>Stützstelle hinzufügen</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function LumpedSuctionLoss({ resistance, onChange }: {
  resistance: Resistance; onChange: (resistance: Resistance) => void;
}) {
  const active = isLumpedSuctionActive(resistance);
  const sections = resistance.mode === 'sections';
  return <details className="pump-disclosure">
    <summary>Alternatives Widerstandsmodell – pauschale Saugverluste
      {active && <span className="pump-summary-description field-description">Aktiv</span>}
    </summary>
    <div className="pump-stack">
      <p className="field-description">Diese Einstellung ersetzt die detaillierte Berechnung der saugseitigen Verluste durch einen prozentualen Anteil der druckseitigen Verlusthöhe.</p>
      <label className="pipe-inline-control">
        <input type="checkbox" checked={active} disabled={!sections}
          onChange={(event) => onChange({ ...resistance, suctionPercentEnabled: event.currentTarget.checked })} />
        Pauschale Saugverluste verwenden
      </label>
      {!sections && <p className="field-description">Diese Einstellung ist für die detaillierte Verlustberechnung verfügbar.</p>}
      {active && <QuantityField label="Anteil der druckseitigen Verlusthöhe in %" field="resistance.suctionPercent"
        value={resistance.suctionPercent} onValue={(suctionPercent) => onChange({ ...resistance, suctionPercent })} />}
    </div>
  </details>;
}

export function ResistanceSettings({ project, result, onChange }: {
  project: HydraulicProject; result?: SystemResult; onChange: (project: HydraulicProject) => void;
}) {
  const { resistance } = project;
  const updateResistance = (resistance: Resistance) => onChange({ ...project, resistance });
  return <div className="pump-stack">
    <PipeEditor pipes={project.pipes} sketch={project} systemResult={result} onChange={(pipes) => onChange({ ...project, pipes })}
      setup={{
        inputs: <ResistanceEditor resistance={resistance} onChange={updateResistance} />,
        visual: <InstallationVisual project={project} result={result} permanent />,
        formulas: <FormulaPanel groups={resistanceFormulas(resistance, project.pipes)} title="Formeln & Beschreibung" compact />,
      }} />
    <LumpedSuctionLoss resistance={resistance} onChange={updateResistance} />
  </div>;
}
