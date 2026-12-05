import { Button } from '../../components/Button';
import { CalculationTemplate } from '../../components/CalculationTemplate';
import { InputSection, SelectField } from '../../components/FormFields';
import { newId, type HydraulicProject, type ResistancePoint } from './model';
import { PumpFieldRow } from './PumpFieldRow';
import { QuantityField } from './QuantityField';
import { units } from './units';
import { useValidationFields } from './validationFields';

type Resistance = HydraulicProject['resistance'];

export function ResistanceEditor({ resistance, onChange }: { resistance: Resistance; onChange: (resistance: Resistance) => void }) {
  const validation = useValidationFields();
  function setPoint(index: number, values: Partial<ResistancePoint>) {
    onChange({ ...resistance, points: resistance.points.map((point, position) => position === index ? { ...point, ...values } : point) });
  }

  return (
    <InputSection title="Widerstandsmodell">
      <SelectField label="Verlustberechnung" error={validation.error('resistance.mode')} value={resistance.mode} onChange={(event) => onChange({ ...resistance, mode: event.currentTarget.value as Resistance['mode'] })}>
        <option value="sections">Rohre und Einbauten</option>
        <option value="quadratic">Widerstandskoeffizient K</option>
        <option value="table">Verlustkennlinie aus Tabelle</option>
      </SelectField>
      {resistance.mode === 'sections' && (
        <details className="pump-disclosure pipe-wide" open={validation.has('resistance.suctionPercent') || undefined}>
          <summary>Ergänzungen zu den Saugverlusten</summary>
          <CalculationTemplate inputTitle={false} inputs={<QuantityField label="Saugseitiger Verlust in % der Druckseitenverluste" field="resistance.suctionPercent" description="Ein eingetragener Prozentsatz ersetzt die detaillierten Saugverluste. Leerlassen für die Berechnung aller Rohrabschnitte." value={resistance.suctionPercent} onValue={(suctionPercent) => onChange({ ...resistance, suctionPercent })} />}
            onReset={() => onChange({ ...resistance, suctionPercent: undefined })} />
        </details>
      )}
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
    </InputSection>
  );
}
