import { CalculationStatus, type CalculationState } from '../../components/CalculationTemplate';
import { DataTable } from '../../components/ToolContent';
import { TraceResult } from './CalculationPreview';
import { type SystemAnalysis, type SystemResult, type TraceStep } from './hydraulics';
import type { HydraulicProject } from './model';
import { PumpValues } from './PumpCalculationParts';
import { formatNumber } from './units';

export const targetLabels = {
  head: 'Erforderliche Förderhöhe Hₐ',
  'outlet-pressure': 'Statischer Austrittsdruck pₐ, absolut',
  'inlet-pressure': 'Statischer Eintrittsdruck pₑ, absolut',
  loss: 'Aus der Bilanz ermittelter Druckverlust Δpᵥ',
} satisfies Record<HydraulicProject['target'], string>;

const issueLabels = { missing: 'Eingabe fehlt', warning: 'Hinweis', critical: 'Kritisch', error: 'Ungültige Eingabe' };

export function AnalysisStatus({ analysis }: { analysis: SystemAnalysis }) {
  if (analysis.issues.length === 0) {
    return <p className="pump-status" data-severity="ok">Hinterlegte Berechnungsbedingungen erfüllt</p>;
  }

  return (
    <ul className="pump-status-list pump-stack">
      {analysis.issues.map((item, index) => (
        <li key={`${item.message}-${index}`}>
          <span className="pump-status" data-severity={item.severity}>{issueLabels[item.severity]}</span>{' '}{item.message}
        </li>
      ))}
    </ul>
  );
}

export function systemState(analysis: SystemAnalysis): CalculationState {
  if (analysis.issues.some(({ severity }) => severity === 'error' || severity === 'critical')) return 'invalid';
  return analysis.result ? 'valid' : 'pending';
}

export function SystemIssues({ analysis }: { analysis: SystemAnalysis }) {
  const hasInput = analysis.issues.some(({ fields }) => fields?.length);
  const state = systemState(analysis);
  return <div className="pump-stack">
    <CalculationStatus state={state}>{state === 'valid' ? 'Die Energiebilanz ist für die aktuellen Eingaben berechenbar.'
      : state === 'invalid' ? 'Die Plausibilitätsprüfung meldet ungültige oder kritische Werte.'
        : 'Für die Berechnung fehlen Eingaben.'} {hasInput ? 'Prüfe die markierten Felder und Rohrabschnitte.' : ''}</CalculationStatus>
    {analysis.issues.length > 0 && <AnalysisStatus analysis={analysis} />}
  </div>;
}

const fmt = formatNumber;

export function ResultSummary({ result, state = 'valid' }: { result: SystemResult; state?: CalculationState }) {
  const extra = [
    ['Geodätischer Anteil', result.geodeticHead, 'm'], ['Druckhöhenanteil', result.pressureHead, 'm'],
    ['Geschwindigkeitshöhendifferenz', result.velocityHead, 'm'], ['Statische Förderhöhe', result.staticHead, 'm'],
    ['Dynamische Förderhöhe', result.dynamicHead, 'm'], ['Verlusthöhe', result.lossHead, 'm'],
    ...(result.target === 'loss' && result.modelledLossHead !== undefined ? [['Verlusthöhe aus dem Widerstandsmodell', result.modelledLossHead, 'm'] as const] : []),
    ...(result.target !== 'loss' ? [['Äquivalenter Druckverlust', result.pressureLoss / 1000, 'kPa'] as const] : []),
    ['Massenstrom ṁ', result.massFlow, 'kg/s'], ['Dynamische Viskosität μ', result.dynamicViscosity * 1000, 'mPa·s'],
    ['Kinematische Viskosität ν', result.kinematicViscosity * 1e6, 'mm²/s'],
  ] as const;
  const pressureResult = result.targetUnit === 'Pa';
  return (
    <>
      <div className="pump-target-result"><PumpValues state={state} values={[[targetLabels[result.target], pressureResult ? result.targetValue / 1000 : result.targetValue,
        pressureResult ? 'kPa' : 'm', true]]} /></div>
      <details className="pump-disclosure">
        <summary>Zusätzliche Ergebnisse</summary>
        <dl className="pump-extra-results">{extra.map(([label, value, unit]) => <div key={label}><dt>{label}</dt><dd>{fmt(value)} {unit}</dd></div>)}</dl>
      </details>
    </>
  );
}

const regimeLabels = { stagnant: 'Stillstand', laminar: 'Laminar', transition: 'Übergangsbereich', turbulent: 'Turbulent' };

export function DetailTables({ result }: { result: SystemResult }) {
  const fittings = result.pipes.flatMap((pipe) => pipe.fittings.map((item) => ({ ...item, pipe: pipe.name })));

  return (
    <div className="pump-stack">
      {result.inlet && result.outlet ? <DataTable caption="Bilanzgrenzen">
        <thead><tr><th scope="col">Punkt</th><th scope="col">p abs. [kPa]</th><th scope="col">p rel. [kPa]</th><th scope="col">v [m/s]</th><th scope="col">p dyn. [kPa]</th><th scope="col">Totalenergiehöhe [m]</th></tr></thead>
        <tbody>
          {([['Eintritt', result.inlet], ['Austritt', result.outlet]] as const).map(([name, point]) => (
            <tr key={name}>
              <th scope="row">{name}</th><td>{fmt(point.absolutePressure / 1000)}</td><td>{fmt(point.gaugePressure / 1000)}</td>
              <td>{fmt(point.velocity)}</td><td>{fmt(point.dynamicPressure / 1000)}</td><td>{fmt(point.totalHead)}</td>
            </tr>
          ))}
        </tbody>
      </DataTable> : <p className="field-description">Für diesen geschlossenen Kreislauf ist kein absoluter Druckbezug vorgegeben. Die Verlusttabellen gelten unabhängig davon.</p>}
      {result.pipes.length > 0 && (
        <DataTable caption="Verluste je Rohrabschnitt">
          <thead><tr><th scope="col">Abschnitt</th><th scope="col">Q [m³/h]</th><th scope="col">v [m/s]</th><th scope="col">Re</th><th scope="col">Strömung</th><th scope="col">λ</th><th scope="col">Hᵥ, Rohr [m]</th><th scope="col">Hᵥ, gesamt [m]</th><th scope="col">Δp [kPa]</th></tr></thead>
          <tbody>
            {result.pipes.map((pipe) => (
              <tr key={pipe.id}>
                <th scope="row">{pipe.name}</th><td>{fmt(pipe.flow * 3600)}</td><td>{fmt(pipe.velocity)}</td><td>{fmt(pipe.reynolds)}</td>
                <td>{regimeLabels[pipe.regime]}</td><td>{pipe.frictionFactor === null ? '–' : fmt(pipe.frictionFactor)}</td>
                <td>{fmt(pipe.pipeLossHead)}</td><td>{fmt(pipe.lossHead)}</td><td>{fmt(pipe.pressureLoss / 1000)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      {fittings.length > 0 && (
        <DataTable caption="Einbauten und Einzelverluste">
          <thead><tr><th scope="col">Einbau</th><th scope="col">Abschnitt</th><th scope="col">vᵢ [m/s]</th><th scope="col">ζᵢ</th><th scope="col">Hᵥ [m]</th><th scope="col">Δp [kPa]</th><th scope="col">Herkunft</th></tr></thead>
          <tbody>
            {fittings.map((item) => (
              <tr key={item.id}>
                <th scope="row">{item.name}</th><td>{item.pipe}</td><td>{fmt(item.velocity)}</td><td>{item.zeta === null ? '–' : fmt(item.zeta)}</td>
                <td>{fmt(item.lossHead)}</td><td>{fmt(item.pressureLoss / 1000)}</td><td>{item.source || 'Manuelle Eingabe'}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}

export function Rechenweg({ trace, state }: { trace: TraceStep[]; state?: CalculationState }) {
  return (
    <details className="pump-disclosure">
      <summary>Berechnung / Rechenweg</summary>
      <div className="pump-stack">
        <p className="field-description">Der Rechenweg zeigt zuerst die Formel, dann die eingesetzten Werte in SI-Einheiten und zuletzt das Ergebnis. Die Zahlen sind für die Anzeige gerundet.</p>
        {trace.map((step, index) => <TraceResult key={step.label + '-' + index} step={step} state={state} />)}
      </div>
    </details>
  );
}
