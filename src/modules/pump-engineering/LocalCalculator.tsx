import { useState } from 'react';
import { SelectField } from '../../components/FormFields';
import { FormulaBlock, ResultCard } from '../../components/ToolContent';
import { localCalculations, localInputs, solveLocal, type LocalTarget, type LocalValues } from './localHydraulics';
import { QuantityField } from './QuantityField';
import { TraceMath } from './TraceMath';
import { formatNumber } from './units';

const targets = Object.keys(localCalculations) as LocalTarget[];

export function LocalCalculator() {
  const [target, setTarget] = useState<LocalTarget>('velocity');
  const [values, setValues] = useState<LocalValues>({});
  const definition = localCalculations[target];
  const result = solveLocal(target, values);

  return (
    <details className="pump-disclosure">
      <summary>Optionale Einzelberechnung für Rohr oder Einbau</summary>
      <div className="pump-stack">
        <p className="field-description">Berechne einen einzelnen Wert, etwa Geschwindigkeit, Durchmesser oder Verlustbeiwert. Die Werte werden separat eingegeben und ändern das Projekt nicht.</p>
        <SelectField label="Gesuchte lokale Grösse" value={target} onChange={(event) => setTarget(event.currentTarget.value as LocalTarget)}>
          {targets.map((key) => <option value={key} key={key}>{localCalculations[key].label}</option>)}
        </SelectField>
        <div className="pump-fields pump-form-row">
          {definition.keys.map((key) => (
            <QuantityField key={key} label={localInputs[key].label} units={localInputs[key].units} value={values[key]} onValue={(value) => setValues({ ...values, [key]: value })} />
          ))}
        </div>
        {result.value !== undefined ? (
          <>
            <ResultCard label={definition.label} value={formatNumber(result.value)} unit={result.unit} />
            <FormulaBlock title="Berechnung / Rechenweg">
              <TraceMath value={result.formula} />
              <TraceMath value={result.substitution} />
              <p>Runder Rohrquerschnitt. λ bezieht sich auf die Verlusthöhe des geraden Rohrs, ζ auf den Bezugsquerschnitt des Einbaus.</p>
            </FormulaBlock>
          </>
        ) : result.invalid ? (
          <p>Prüfe die Werte für {result.invalid.map((key) => localInputs[key].label).join(', ')}.</p>
        ) : <p>Ergänze die angezeigten Eingaben, um das Ergebnis zu berechnen.</p>}
      </div>
    </details>
  );
}
