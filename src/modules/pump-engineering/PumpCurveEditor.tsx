import { useState } from 'react';
import { Button } from '../../components/Button';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { SelectField } from '../../components/FormFields';
import { DataTable } from '../../components/ToolContent';
import { createPumpCurveRows, newId, type PumpCurveRow } from './model';
import { PumpFormulas } from './PumpCalculationParts';
import { bestEfficiency, flowDifference, parseCurveClipboard, type CurveIssue, type OperatingPoints, type PumpPoint } from './pumpCharacteristics';
import { solvePumpPower } from './pumpPower';
import { finite } from './specialHydraulics';
import { formatNumber as fmt, parseDecimal, units } from './units';

const columns = [
  ['flow', 'Q', 'Volumenstrom Q', units.flow],
  ['head', 'H', 'Förderhöhe H', units.length],
  ['efficiency', 'η', 'Pumpenwirkungsgrad η', units.percent],
  ['required', <>NPSH<sub>erf</sub></>, 'NPSH erforderlich', units.length],
  ['shaft', <>P<sub>W</sub></>, 'Wellenleistung P_W', units.power],
] as const;

type CurveColumn = typeof columns[number][0];

function text(value?: number, scale = 1) {
  return finite(value) && finite(value * scale) ? fmt(value * scale) : '–';
}

function CurveCell({ label, invalid, value, factor, onChange }: {
  label: string; invalid?: boolean; value?: number; factor: number; onChange: (value?: number) => void;
}) {
  const [draft, setDraft] = useState<{ text: string; value?: number }>();
  return <input className="field-control" inputMode="decimal" aria-label={label}
    aria-invalid={invalid || (value !== undefined && !finite(value)) || undefined}
    value={draft && Object.is(draft.value, value) ? draft.text : finite(value) ? fmt(value / factor) : ''}
    onChange={(event) => {
      const text = event.currentTarget.value;
      const parsed = parseDecimal(text);
      const value = parsed === undefined ? undefined : parsed * factor;
      setDraft({ text, value });
      onChange(value);
    }} />;
}

export function PumpCurveInputs({ rows, onRows, issue }: {
  rows: PumpCurveRow[]; onRows: (rows: PumpCurveRow[]) => void; issue?: CurveIssue;
}) {
  const [clipboardMessage, setClipboardMessage] = useState('');
  const [unitSelections, setUnitSelections] = useState<Partial<Record<CurveColumn, number>>>({});
  const fields = columns.map(([key, short, label, available]) => ({ key, short, label, available, unit: available[unitSelections[key] ?? 0] }));
  return <div className="pump-stack" tabIndex={0} aria-label="Stützpunkte eingeben oder aus Excel einfügen" onPaste={(event) => {
    const raw = event.clipboardData.getData('text');
    if (!/[\t;\n]/.test(raw)) return;
    event.preventDefault();
    const parsed = parseCurveClipboard(raw, fields.map(({ unit }) => unit.factor));
    if (!parsed) { setClipboardMessage('Die eingefügten Zeilen müssen in der Reihenfolge Q, H, η, NPSH und P stehen.'); return; }
    const existing = rows.filter(({ values }) => Object.values(values).some((value) => value !== undefined));
    const imported = parsed.map((values) => ({ id: newId(), values }));
    const next = [...existing, ...imported];
    onRows(next.length >= 3 ? next : [...next, ...createPumpCurveRows().slice(next.length)]);
    setClipboardMessage(imported.length + ' Kennlinienpunkte eingefügt.');
  }}>
    <p className="field-description">Mindestens drei Q-H-Punkte bei gleicher Drehzahl eingeben. Excel-Zeilen lassen sich in Spaltenreihenfolge und in den gewählten Einheiten einfügen.</p>
    <div role="region" tabIndex={0} aria-label="Eingabetabelle der Pumpenkennlinie" className="pump-curve-scroll"><DataTable className="pump-curve-entry" caption="Stützpunkte der Pumpenkennlinie">
      <colgroup><col className="pump-curve-point-column" />{fields.map(({ key }) => <col key={key} data-curve-column={key} />)}<col className="pump-curve-action-column" /></colgroup>
      <thead><tr><th scope="col" aria-label="Punkt">Nr.</th>{fields.map(({ key, short, label, unit, available }) => <th key={key} scope="col" title={label} data-curve-column={key}>
        <div className="pump-curve-heading"><span className="pump-curve-symbol">{short}</span>{available.length === 1 ? <span>[{unit.label}]</span> :
          <select className="field-control" aria-label={`Einheit für ${label}`} value={unitSelections[key] ?? 0}
            onChange={(event) => setUnitSelections({ ...unitSelections, [key]: Number(event.currentTarget.value) })}>
            {available.map((item, index) => <option key={item.label} value={index}>{item.label}</option>)}
          </select>}</div>
      </th>)}<th scope="col">Aktion</th></tr></thead>
      <tbody>{rows.map((row, index) => (
        <tr key={row.id}><th scope="row">{index + 1}</th>
          {fields.map(({ key, label, unit }) => <td key={key}>
            <CurveCell key={unit.label} label={label + ', Punkt ' + (index + 1) + ' [' + unit.label + ']'}
              invalid={issue?.row === index && issue.fields.includes(key)} value={row.values[key]} factor={unit.factor}
              onChange={(value) => onRows(rows.map((item) => item.id === row.id
                ? { ...row, values: { ...row.values, [key]: value } } : item))} />
          </td>)}
          <td><Button variant="secondary" aria-label={'Kennlinienpunkt ' + (index + 1) + ' entfernen'} onClick={() => onRows(rows.filter(({ id }) => id !== row.id))}>×</Button></td>
        </tr>
      ))}</tbody>
    </DataTable></div>
    <div className="pump-actions"><Button variant="secondary" onClick={() => onRows([...rows, { id: newId(), values: {} }])}>+ Kennlinienpunkt hinzufügen</Button></div>
    {clipboardMessage && <p className="field-description" role="status">{clipboardMessage}</p>}
  </div>;
}

export function PumpCurveEditor({ rows, onRows, message, issue, operating, combined, selected, onSelect, best, flow, density }: {
  rows: PumpCurveRow[];
  onRows: (rows: PumpCurveRow[]) => void;
  message?: string;
  issue?: CurveIssue;
  operating: OperatingPoints;
  combined?: boolean;
  selected?: PumpPoint;
  onSelect: (point: number | undefined) => void;
  best: ReturnType<typeof bestEfficiency>;
  flow?: number;
  density?: number;
}) {
  const points = operating.points ?? [];

  const summary = <div className="pump-stack">
    {combined && <p className="field-description">Die Eingabetabelle gehört zu Pumpe 1. Die Ist-Betriebspunkte beziehen sich auf die gemeinsame Kennlinie.</p>}
    {operating.message && <p className="field-description">{operating.message}</p>}
    {points.length > 0 && <DataTable caption="Berechnete Ist-Betriebspunkte">
      <thead><tr><th scope="col">Punkt</th><th scope="col">Q [m³/h]</th><th scope="col">H [m]</th><th scope="col">η [%]</th><th scope="col">NPSH erf. [m]</th><th scope="col">P_W [kW]</th><th scope="col">ΔQ [m³/h]</th><th scope="col">ΔQ [%]</th><th scope="col">ΔQ zum BEP [%]</th></tr></thead>
      <tbody>{points.map((point, index) => {
        const { flow: q, head, efficiency, required, shaft } = point;
        const power = solvePumpPower('shaft', { ...point, density });
        const relative = finite(flow) ? flowDifference(q, flow) : undefined;
        return <tr key={q}><th scope="row">{index + 1}</th><td>{text(q, 3600)}</td><td>{text(head)}</td>
          <td>{text(efficiency, 100)}</td><td>{text(required)}</td><td>{text(shaft ?? power.values?.shaft, 0.001)}</td>
          <td>{text(relative?.absolute, 3600)}</td><td>{text(relative?.relative, 100)}</td>
          <td>{best?.isBep ? text(flowDifference(q, best.point.flow).relative, 100) : '–'}</td></tr>;
      })}</tbody>
    </DataTable>}
    {(points.length > 1 || (operating.overlap && points.length > 0)) && <SelectField label="Ist-Betriebspunkt für Zusatzrechnungen" value={selected?.flow ?? ''} onChange={(event) => onSelect(event.currentTarget.value === '' ? undefined : Number(event.currentTarget.value))}>
      <option value="">Keinen Ist-Betriebspunkt wählen</option>
      {points.map((point, index) => <option key={point.flow} value={point.flow}>Punkt {index + 1} · {text(point.flow, 3600)} m³/h</option>)}
    </SelectField>}
    {best ? <p className="field-description"><strong>{best.isBep ? 'BEP' : 'Höchster bekannter Wirkungsgradpunkt'}</strong>{' · '}
      {text(best.point.flow, 3600)} m³/h · {text(best.point.head)} m · η {text(best.point.efficiency, 100)} %
      {!best.isBep && '. Für einen eindeutigen BEP muss das Maximum durch niedrigere Wirkungsgrade beidseits eingegrenzt sein.'}
    </p> : !message && !combined && <p className="field-description">Für einen BEP werden Wirkungsgrad-Stützpunkte benötigt.</p>}
    {flow === 0 && points.length > 0 && <p className="field-description">Bei einem Soll-Volumenstrom von null ist die prozentuale Abweichung nicht definiert.</p>}
  </div>;

  return <CalculationTemplate layout="wide-inputs" inputTitle={false} inputs={<PumpCurveInputs key={rows[0]?.id} rows={rows} onRows={onRows} issue={issue} />} formulas={<PumpFormulas ids={['operating']} />}
    onReset={() => { onRows(createPumpCurveRows()); onSelect(undefined); }}
    results={!message ? summary : undefined}
    status={<CalculationStatus state={issue ? 'invalid' : message ? 'pending' : 'valid'}>{message ?? 'Die eingegebenen Stützpunkte bilden die Pumpenkennlinie.'}</CalculationStatus>} />;
}
