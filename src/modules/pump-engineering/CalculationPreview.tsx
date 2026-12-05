import { CalculationStep, EquationTerms, type EquationTerm } from '../../components/CalculationStep';
import type { CalculationState } from '../../components/CalculationTemplate';
import { TraceMath } from '../../components/TraceMath';
import { balanceSteps, rearrangedSteps } from './calculationSteps';
import type { SystemResult, TraceStep } from './hydraulics';
import type { velocityTriangle } from './specialHydraulics';
import { formatNumber as fmt, gravity } from './units';

export function TraceResult({ step, state }: { step: TraceStep; state?: CalculationState }) {
  return <CalculationStep title={step.label} formula={step.formula} substituted={step.substitution}
    result={fmt(step.value) + (step.unit === '1' ? '' : ' ' + step.unit)} state={state}>
    {step.note && <p className="field-description">{step.note}</p>}
    {step.source && <p className="field-description">Quelle · {step.source}</p>}
  </CalculationStep>;
}

export function BalancePreview({ result, state }: { result?: SystemResult; state: CalculationState }) {
  if (!result) return <CalculationStep title="Erweiterte Bernoulli-Gleichung"
    formula="Hₐ = (zₐ − zₑ) + (pₐ − pₑ)/(ρ·g) + (vₐ² − vₑ²)/(2·g) + ΣHᵥ,ᵢ" state={state} />;

  const { formula, substituted, reasons } = balanceSteps(result);
  return <div className="pump-stack">
    <CalculationStep title="Erweiterte Bernoulli-Gleichung" formula={formula} substituted={substituted} result={fmt(result.head) + ' m'} state={state}>
      {reasons.length > 0 && <ul className="field-description pump-status-list">{reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}
    </CalculationStep>
    {rearrangedSteps(result).map((step) => <TraceResult key={step.label} step={step} state={state} />)}
  </div>;
}

type Triangle = ReturnType<typeof velocityTriangle>;

export function EulerPreview({ inlet, outlet, head }: { inlet: Triangle; outlet: Triangle; head?: number }) {
  const cancelledInlet = inlet?.tangential === 0 ? 'Der Eintritt ist drallfrei. cᵤ₁ ist null.' : undefined;
  const makeFraction = (numeric: boolean) => {
    const terms: EquationTerm[] = [
      { text: numeric && outlet ? fmt(outlet.rim) + ' m/s · ' + fmt(outlet.tangential) + ' m/s' : 'u₂ · cᵤ₂' },
      { text: '−' },
      { text: numeric && inlet ? fmt(inlet.rim) + ' m/s · ' + fmt(inlet.tangential) + ' m/s' : 'u₁ · cᵤ₁', cancelled: cancelledInlet },
    ];
    return <div className="pump-math-fraction"><EquationTerms terms={terms} /><TraceMath value={numeric ? gravity + ' m/s²' : 'g'} /></div>;
  };
  return <CalculationStep title="Euler-Gleichung" formula={<><TraceMath value="H_th =" />{makeFraction(false)}</>}
    substituted={head === undefined ? undefined : makeFraction(true)} result={head === undefined ? undefined : fmt(head) + ' m'}>
    {cancelledInlet && <p className="field-description">{cancelledInlet}</p>}
  </CalculationStep>;
}
