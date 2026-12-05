import { useId, type ReactNode } from 'react';
import { Button } from './Button';

interface CalculationTemplateProps {
  visual?: ReactNode;
  inputs?: ReactNode;
  formulas?: ReactNode;
  results?: ReactNode;
  status?: ReactNode;
  trace?: ReactNode;
  diagrams?: ReactNode;
  onReset?: () => void;
  layout?: 'balanced' | 'wide-inputs' | 'stacked';
  resultsBelowInputs?: boolean;
  inputTitle?: false;
  title?: string;
}

export function CalculationTemplate({ visual, inputs, formulas, results, status, trace, diagrams, onReset,
  layout = 'balanced', resultsBelowInputs, inputTitle, title }: CalculationTemplateProps) {
  const id = useId();
  return (
    <section className="calculation-template" aria-labelledby={title ? id : undefined}>
      {title && <h3 className="calculation-title" id={id}>{title}</h3>}
      <div className="calculation-grid" data-layout={layout} data-columns={Boolean(formulas && (visual || inputs || onReset))}
        data-results-below-inputs={resultsBelowInputs || undefined}>
        {(visual || inputs || onReset) && <div className="calculation-inputs">
          {visual}
          {inputs && <>{inputTitle !== false && <h4>Eingabeparameter</h4>}{inputs}</>}
          {onReset && <div><Button variant="secondary" onClick={onReset}><span aria-hidden="true">↺</span> Zurücksetzen</Button></div>}
        </div>}
        {(results || status) && <div className="calculation-results">
          {results && <><h4>Berechnungsergebnisse</h4>{results}</>}
          {status}
        </div>}
        {formulas && <div className="calculation-formulas">{formulas}</div>}
        {trace && <div className="calculation-trace">{trace}</div>}
        {diagrams && <div className="calculation-diagrams">{diagrams}</div>}
      </div>
    </section>
  );
}

export type CalculationState = 'valid' | 'invalid' | 'pending';

export function CalculationStatus({ state, children }: { state: CalculationState; children: ReactNode }) {
  return <p className="calculation-status" data-state={state} role="status">
    <span aria-hidden="true">{state === 'valid' ? '✓' : state === 'invalid' ? '⚠' : '○'}</span>{' '}{children}
  </p>;
}

export interface CalculationValue {
  label: string;
  value?: number;
  unit?: string;
  primary?: boolean;
}

export function CalculationValues({ values, state, format = String }: {
  values: readonly CalculationValue[];
  state?: CalculationState;
  format?: (value: number) => string;
}) {
  return <dl className="calculation-values" data-state={state}>
    {values.map(({ label, value, unit, primary }) => {
      const known = value !== undefined && Number.isFinite(value);
      return <div key={label}><dt>{label}</dt><dd data-primary={Boolean(primary && known)}>
        {known ? <>{format(value)}{unit && <small> {unit}</small>}</> : '–'}
      </dd></div>;
    })}
  </dl>;
}
