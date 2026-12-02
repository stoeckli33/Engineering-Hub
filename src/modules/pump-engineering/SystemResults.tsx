import { useState } from 'react';
import { DataTable, FormulaBlock, ResultCard } from '../../components/ToolContent';
import { calculateSystem, type SystemAnalysis, type SystemResult, type TraceStep } from './hydraulics';
import type { HydraulicProject } from './model';
import { QuantityField } from './QuantityField';
import { formatNumber, units } from './units';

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

const fmt = formatNumber;

export function ResultSummary({ result }: { result: SystemResult }) {
  return (
    <div className="pump-fields">
      <ResultCard label={targetLabels[result.target]} value={fmt(result.targetValue)} unit={result.targetUnit} />
      <ResultCard label="Geodätische Förderhöhe" value={fmt(result.geodeticHead)} unit="m" />
      <ResultCard label="Druckhöhenanteil" value={fmt(result.pressureHead)} unit="m" />
      <ResultCard label="Geschwindigkeitshöhendifferenz" value={fmt(result.velocityHead)} unit="m" />
      <ResultCard label="Statische Förderhöhe" value={fmt(result.staticHead)} unit="m" />
      <ResultCard label="Dynamische Förderhöhe" value={fmt(result.dynamicHead)} unit="m" />
      <ResultCard label="Verlusthöhe" value={fmt(result.lossHead)} unit="m" />
      {result.target === 'loss' && result.modelledLossHead !== undefined && (
        <ResultCard label="Verlusthöhe aus dem Widerstandsmodell" value={fmt(result.modelledLossHead)} unit="m" />
      )}
      <ResultCard label="Äquivalenter Druckverlust" value={fmt(result.pressureLoss / 1000)} unit="kPa" />
      <ResultCard label="Massenstrom ṁ" value={fmt(result.massFlow)} unit="kg/s" />
      <ResultCard label="Dynamische Viskosität μ" value={fmt(result.dynamicViscosity * 1000)} unit="mPa·s" />
      <ResultCard label="Kinematische Viskosität ν" value={fmt(result.kinematicViscosity * 1e6)} unit="mm²/s" />
    </div>
  );
}

const regimeLabels = { stagnant: 'Stillstand', laminar: 'Laminar', transition: 'Übergangsbereich', turbulent: 'Turbulent' };

export function DetailTables({ result }: { result: SystemResult }) {
  const fittings = result.pipes.flatMap((pipe) => pipe.fittings.map((item) => ({ ...item, pipe: pipe.name })));

  return (
    <div className="pump-stack">
      <DataTable caption="Bilanzgrenzen">
        <thead><tr><th scope="col">Punkt</th><th scope="col">p abs. [kPa]</th><th scope="col">p rel. [kPa]</th><th scope="col">v [m/s]</th><th scope="col">p dyn. [kPa]</th><th scope="col">Totalenergiehöhe [m]</th></tr></thead>
        <tbody>
          {([['Eintritt', result.inlet], ['Austritt', result.outlet]] as const).map(([name, point]) => (
            <tr key={name}>
              <th scope="row">{name}</th><td>{fmt(point.absolutePressure / 1000)}</td><td>{fmt(point.gaugePressure / 1000)}</td>
              <td>{fmt(point.velocity)}</td><td>{fmt(point.dynamicPressure / 1000)}</td><td>{fmt(point.totalHead)}</td>
            </tr>
          ))}
        </tbody>
      </DataTable>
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

export function Rechenweg({ trace }: { trace: TraceStep[] }) {
  return (
    <details className="pump-disclosure">
      <summary>Berechnung / Rechenweg</summary>
      <div className="pump-stack">
        <p>Q in m³/s, D, L und k in m, p in Pa, ρ in kg/m³, μ in Pa·s, ν in m²/s. Für die Eingabe gelten 1 m³/h = 1/3600 m³/s, 1 mm = 10⁻³ m und 1 bar = 100 000 Pa. Zahlen werden für die Anzeige gerundet.</p>
        {trace.map((step, index) => (
          <FormulaBlock key={`${step.label}-${index}`} title={step.label}>
            <div className="pump-trace">
              <p>{step.formula}</p>
              <p>{step.substitution}</p>
              <p><strong>{fmt(step.value)} {step.unit}</strong></p>
              {step.note && <p>{step.note}</p>}
              {step.source && <p>Quelle · {step.source}</p>}
            </div>
          </FormulaBlock>
        ))}
      </div>
    </details>
  );
}

export function SystemCurve({ project }: { project: HydraulicProject }) {
  const [active, setActive] = useState(false);
  const [maxFlow, setMaxFlow] = useState<number>();

  if (project.target !== 'head') return null;

  const usesFixedLoss = project.resistance.mode === 'sections' && project.pipes.some((pipe) => (
    pipe.enabled && !(pipe.side === 'suction' && project.resistance.suctionPercent !== undefined)
    && pipe.fittings.some((fitting) => fitting.enabled && fitting.value !== 0 && (fitting.method === 'pressure' || fitting.method === 'head'))
  ));
  if (usesFixedLoss) {
    return <p>Direkt eingegebene Einzelverluste gelten am vorgegebenen Förderstrom. Verwende K oder tabellierte Verluste, um mehrere Förderströme auszuwerten.</p>;
  }

  const range = maxFlow ?? (project.flow ?? 0) * 2;
  const flows = project.resistance.mode === 'table'
    ? project.resistance.points.flatMap(({ flow }) => flow === undefined ? [] : [flow]).sort((a, b) => a - b)
    : Array.from({ length: 11 }, (_, index) => range * (index / 10));
  const samples = active ? [...new Set(flows)].filter((flow) => Number.isFinite(flow) && flow >= 0).map((flow) => ({
    flow, result: calculateSystem({ ...project, flow }).result,
  })) : [];

  return (
    <details className="pump-disclosure" onToggle={(event) => setActive(event.currentTarget.open)}>
      <summary>Anlagenkennlinie als Wertetabelle</summary>
      <div className="pump-stack">
        {project.resistance.mode !== 'table' && <QuantityField label="Oberer Volumenstrom der Wertetabelle" value={range} onValue={setMaxFlow} units={units.flow} />}
        {project.resistance.mode !== 'table' && (!Number.isFinite(range) || range < 0) && <p>Gib einen nichtnegativen oberen Volumenstrom ein.</p>}
        {samples.length > 0 && (
          <DataTable caption="Anlagenkennlinie in Förderrichtung">
            <thead><tr><th scope="col">Q [m³/h]</th><th scope="col">Hₐ [m]</th><th scope="col">Hᵥ [m]</th></tr></thead>
            <tbody>
              {samples.map(({ flow, result }) => (
                <tr key={flow}>
                  <th scope="row">{fmt(flow * 3600)}</th><td>{result ? fmt(result.head) : 'Ausserhalb des Modells'}</td><td>{result ? fmt(result.lossHead) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </div>
    </details>
  );
}
