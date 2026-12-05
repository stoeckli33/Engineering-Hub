import { useState } from 'react';
import { Button } from '../../components/Button';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { SelectField } from '../../components/FormFields';
import { DataTable } from '../../components/ToolContent';
import { newId } from './model';
import { PumpFormulas } from './PumpCalculationParts';
import { bestEfficiency, flowDifference, parseCurveClipboard, type CurveIssue, type OperatingPoints, type PumpPoint } from './pumpCharacteristics';
import { solvePumpPower } from './pumpPower';
import { finite } from './specialHydraulics';
import { formatNumber as fmt, parseDecimal, units } from './units';

export interface CurveRow { id: string; values: Partial<PumpPoint>; draft: Partial<Record<keyof PumpPoint, string>> }
export const emptyCurveRows = () => Array.from({ length: 3 }, () => ({ id: newId(), values: {}, draft: {} }));
const columns = [
  ['flow', 'Q', 'Volumenstrom Q', units.flow[0]],
  ['head', 'H', 'Förderhöhe H', units.length[0]],
  ['efficiency', 'η', 'Pumpenwirkungsgrad η', units.percent[0]],
  ['required', 'NPSH erf.', 'NPSH erforderlich', units.length[0]],
  ['shaft', 'P_W', 'Wellenleistung P_W', units.power[0]],
] as const;

function text(value?: number, scale = 1) {
  return finite(value) && finite(value * scale) ? fmt(value * scale) : '–';
}

export function PumpCurveEditor({ rows, onRows, message, issue, operating, selected, onSelect, best, flow, density }: {
  rows: CurveRow[];
  onRows: (rows: CurveRow[]) => void;
  message?: string;
  issue?: CurveIssue;
  operating: OperatingPoints;
  selected?: PumpPoint;
  onSelect: (point: number | undefined) => void;
  best: ReturnType<typeof bestEfficiency>;
  flow?: number;
  density?: number;
}) {
  const [clipboardMessage, setClipboardMessage] = useState('');
  const points = operating.points ?? [];
  const table = <div className="pump-stack" tabIndex={0} aria-label="Stützpunkte eingeben oder aus Excel einfügen" onPaste={(event) => {
    const raw = event.clipboardData.getData('text');
    if (!/[\t;\n]/.test(raw)) return;
    event.preventDefault();
    const parsed = parseCurveClipboard(raw);
    if (!parsed) { setClipboardMessage('Die eingefügten Zeilen müssen in der Reihenfolge Q, H, η, NPSH und P stehen.'); return; }
    const existing = rows.filter(({ values }) => Object.values(values).some((value) => value !== undefined));
    const imported = parsed.map((values) => ({ id: newId(), values, draft: {} }));
    const next = [...existing, ...imported];
    onRows(next.length >= 3 ? next : [...next, ...emptyCurveRows().slice(next.length)]);
    setClipboardMessage(imported.length + ' Kennlinienpunkte eingefügt.');
  }}>
    <p className="field-description">Mindestens drei Q-H-Punkte bei gleicher Drehzahl eingeben. Excel-Zeilen lassen sich in Spaltenreihenfolge einfügen.</p>
    <DataTable className="pump-curve-entry" caption="Stützpunkte der Pumpenkennlinie">
      <thead><tr><th scope="col">Punkt</th>{columns.map(([key, short, label, unit]) => <th key={key} scope="col" title={label}>{short} [{unit.label}]</th>)}<th scope="col">Aktion</th></tr></thead>
      <tbody>{rows.map((row, index) => (
        <tr key={row.id}><th scope="row">{index + 1}</th>
          {columns.map(([key, , label, unit]) => <td key={key}>
            <input className="field-control" inputMode="decimal" aria-label={label + ', Punkt ' + (index + 1) + ' [' + unit.label + ']'}
              aria-invalid={((issue?.row === index && issue.fields.includes(key)) || (row.values[key] !== undefined && !finite(row.values[key]))) || undefined}
              value={row.draft[key] ?? (finite(row.values[key]) ? fmt(row.values[key]! / unit.factor) : '')}
              onChange={(event) => {
                const draft = event.currentTarget.value;
                const parsed = parseDecimal(draft);
                onRows(rows.map((item) => item.id === row.id ? { ...row, draft: { ...row.draft, [key]: draft },
                  values: { ...row.values, [key]: parsed === undefined ? undefined : parsed * unit.factor } } : item));
              }} />
          </td>)}
          <td><Button variant="secondary" aria-label={'Kennlinienpunkt ' + (index + 1) + ' entfernen'} onClick={() => onRows(rows.filter(({ id }) => id !== row.id))}>×</Button></td>
        </tr>
      ))}</tbody>
    </DataTable>
    <div className="pump-actions"><Button variant="secondary" onClick={() => onRows([...rows, emptyCurveRows()[0]])}>+ Kennlinienpunkt hinzufügen</Button></div>
    {clipboardMessage && <p className="field-description" role="status">{clipboardMessage}</p>}
  </div>;

  const summary = <div className="pump-stack">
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
    </p> : !message && <p className="field-description">Für einen BEP werden Wirkungsgrad-Stützpunkte benötigt.</p>}
    {flow === 0 && points.length > 0 && <p className="field-description">Bei einem Soll-Volumenstrom von null ist die prozentuale Abweichung nicht definiert.</p>}
  </div>;

  return <CalculationTemplate layout="wide-inputs" inputTitle={false} inputs={table} formulas={<PumpFormulas ids={['operating']} />}
    onReset={() => { onRows(emptyCurveRows()); onSelect(undefined); setClipboardMessage(''); }}
    results={!message ? summary : undefined}
    status={<CalculationStatus state={issue ? 'invalid' : message ? 'pending' : 'valid'}>{message ?? 'Die eingegebenen Stützpunkte bilden die Pumpenkennlinie.'}</CalculationStatus>} />;
}
