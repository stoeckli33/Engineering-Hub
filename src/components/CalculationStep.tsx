import { isValidElement, type ReactElement, type ReactNode } from 'react';
import type { CalculationState } from './CalculationTemplate';
import { TraceMath } from './TraceMath';

export interface EquationTerm { text: string; cancelled?: string }
type Equation = string | readonly EquationTerm[] | ReactElement;

export function EquationTerms({ terms }: { terms: readonly EquationTerm[] }) {
  return <div className="calculation-equation">
    {terms.map(({ text, cancelled }, index) => <div key={index} data-cancelled={Boolean(cancelled)} title={cancelled}>
      <TraceMath value={text} />
      {cancelled && <span className="visually-hidden"> · {cancelled}</span>}
    </div>)}
  </div>;
}

function expression(value: Equation) {
  if (typeof value === 'string') return <TraceMath value={value} />;
  return isValidElement(value) ? value : <EquationTerms terms={value} />;
}

export function CalculationStep({ title, formula, substituted, result, state = 'valid', children }: {
  title?: string;
  formula: Equation;
  substituted?: Equation;
  result?: string;
  state?: CalculationState;
  children?: ReactNode;
}) {
  return <div className="calculation-step">
    {title && <h4>{title}</h4>}
    <div className="calculation-equation">
      {expression(formula)}
      {substituted && <><TraceMath value="=" />{expression(substituted)}</>}
      {result && <TraceMath value="=" />}
    </div>
    {result && <div className="calculation-answer" data-state={state}><TraceMath value={result} /></div>}
    {children}
  </div>;
}
