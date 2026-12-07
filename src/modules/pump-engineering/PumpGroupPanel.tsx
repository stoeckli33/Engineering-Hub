import { useState } from 'react';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { InputField, SelectField } from '../../components/FormFields';
import { DataTable } from '../../components/ToolContent';
import { createHydraulicPump, type HydraulicProject, type PumpSetup } from './model';
import { buildPumpCurve, combinePumpCurves, findPumpOperatingPoints, type OperatingPoints, type PumpCurveData } from './pumpCharacteristics';
import { PumpCurveInputs } from './PumpCurveEditor';
import { PumpFormulas } from './PumpCalculationParts';
import { SystemChart } from './SystemChart';
import { formatNumber } from './units';

export function PumpGroupPanel({ project, first, second, combined, activeOperating, onSetup }: {
  project: HydraulicProject; first?: PumpCurveData;
  second: ReturnType<typeof buildPumpCurve>;
  combined?: ReturnType<typeof combinePumpCurves>;
  activeOperating?: OperatingPoints;
  onSetup: (values: Partial<PumpSetup>) => void;
}) {
  const [initialPump] = useState(createHydraulicPump);
  const [open, setOpen] = useState(false);
  const secondary = project.pumpSetup?.secondary ?? initialPump;
  const rows = secondary.curve;
  const connection = project.pumpSetup?.connection ?? 'series';
  const curve = combined?.curve;
  const operating = activeOperating ?? (open && curve ? findPumpOperatingPoints(project, curve) : undefined);
  const title = connection === 'series' ? 'Gemeinsame Kennlinie · Serie' : 'Gemeinsame Kennlinie · Parallel';

  return <details className="pump-disclosure" id="pump-group-curves" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Zwei Pumpen über Kennlinien verschalten</summary>
    <CalculationTemplate layout="wide-inputs" inputs={<>
      <SelectField label="Verschaltung der Kennlinien" value={connection}
        onChange={(event) => onSetup({ connection: event.currentTarget.value as PumpSetup['connection'] })}>
        <option value="series">Serie · Förderhöhen bei gleichem Q addieren</option>
        <option value="parallel">Parallel · Volumenströme bei gleicher H addieren</option>
      </SelectField>
      <InputField type="checkbox" label="Gemeinsame Kennlinie im Hauptdiagramm verwenden" checked={project.pumpSetup?.useCombined ?? false}
        onChange={(event) => onSetup({ useCombined: event.currentTarget.checked })} />
      <p className="field-description">Pumpe 1 verwendet die Kennlinie aus dem Eingabebereich. Für Pumpe 2 werden eigene Stützpunkte erfasst. Die gemeinsame Kennlinie gilt im überlappenden Messbereich, in dem beide Pumpen fördern.</p>
      <PumpCurveInputs rows={rows} issue={second.issue} onRows={(curve) => onSetup({ secondary: { ...secondary, curve } })} />
    </>} formulas={<PumpFormulas ids={['configuration', 'operating']} />}
      status={<CalculationStatus state={combined?.message || second.issue ? 'invalid' : curve ? 'valid' : 'pending'}>
        {combined?.message ?? second.message ?? (!first ? 'Ergänze die Kennlinie für Pumpe 1 im Eingabebereich.' : title)}
      </CalculationStatus>}
      results={open && curve && <div className="pump-stack">
        <SystemChart project={project} pumps={[{ id: 'pump', title, points: curve.points }]} markers={{ ist: operating?.points }} />
        {operating?.message && <p className="field-description">{operating.message}</p>}
        {!!operating?.points?.length && <DataTable caption="Ist-Betriebspunkte der Pumpenschaltung">
          <thead><tr><th scope="col">Volumenstrom Q [m³/h]</th><th scope="col">Förderhöhe H [m]</th></tr></thead>
          <tbody>{operating.points.map(({ flow, head }) => <tr key={flow}><td>{formatNumber(flow * 3600)}</td><td>{formatNumber(head)}</td></tr>)}</tbody>
        </DataTable>}
      </div>} />
  </details>;
}
