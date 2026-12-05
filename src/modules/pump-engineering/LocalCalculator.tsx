import { useState } from 'react';
import { CalculationStep } from '../../components/CalculationStep';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { FormulaPanel, type FormulaGroup } from '../../components/FormulaPanel';
import { SelectField } from '../../components/FormFields';
import { PipeSectionSketch } from './InstallationVisuals';
import { localCalculations, localParameter, localSiUnit, solveLocal, type LocalTarget, type LocalValues } from './localHydraulics';
import { PumpValues } from './PumpCalculationParts';
import { QuantityField } from './QuantityField';
import { formatNumber } from './units';

const targets = Object.keys(localCalculations) as LocalTarget[];

export function LocalCalculator() {
  const [target, setTarget] = useState<LocalTarget>('velocity');
  const [values, setValues] = useState<LocalValues>({});
  const definition = localCalculations[target];
  const result = solveLocal(target, values);
  const unit = 'unit' in definition ? definition.unit : undefined;
  const variables: FormulaGroup['variables'][number][] = definition.keys.map((key) => {
    const { symbol, name, units } = localParameter(target, key);
    return [symbol, name, localSiUnit(units)];
  });
  if (definition.formula.includes('g')) variables.push(['g', 'Erdbeschleunigung', 'm/s²']);
  if (definition.formula.includes('π')) variables.push(['π', 'Kreiszahl', '–']);
  const symbol = definition.formula.split(' = ')[0];
  variables.push([symbol, definition.label, unit ?? '–']);

  return (
    <details className="pump-disclosure">
      <summary>Optionale Einzelberechnung für Rohr oder Einbau
        <span className="field-description pump-summary-description">Berechne eine einzelne Grösse mit separaten Eingabewerten für Rohr oder Einbau.</span>
      </summary>
      <CalculationTemplate resultsBelowInputs visual={<PipeSectionSketch />} inputs={<>
        <SelectField label="Gesuchte lokale Grösse" value={target} onChange={(event) => setTarget(event.currentTarget.value as LocalTarget)}>
          {targets.map((key) => <option value={key} key={key}>{localCalculations[key].label}</option>)}
        </SelectField>
        {definition.keys.map((key) => {
          const { symbol, name, units } = localParameter(target, key);
          return <QuantityField key={key} label={name + ' ' + symbol} units={units} value={values[key]} onValue={(value) => setValues({ ...values, [key]: value })} />;
        })}
      </>} onReset={() => { setValues({}); setTarget('velocity'); }}
        formulas={<FormulaPanel compact title="Formeln und Beschreibung" groups={[{ id: target, title: definition.label,
          equations: [definition.formula], variables, explanation: target === 'zeta' ? 'Verwende die Geschwindigkeit am Bezugsquerschnitt des Einbaus.' : target === 'pressure' ? 'Verwende für beide Drücke denselben Druckbezug.' : undefined }]} />}
        results={<PumpValues values={[[definition.label, result.value, unit ?? '', true]]} />}
        status={<CalculationStatus state={result.value !== undefined ? 'valid' : result.invalid ? 'invalid' : 'pending'}>
          {result.value !== undefined ? 'Die gewählte Grösse ist berechenbar.' : result.invalid
            ? 'Prüfe die Werte für ' + result.invalid.map((key) => localParameter(target, key).name).join(', ') + '.'
            : 'Ergänze die angezeigten Eingaben.'}
        </CalculationStatus>}
        trace={result.value !== undefined && <CalculationStep formula={definition.formula} substituted={result.substitution}
          result={formatNumber(result.value) + (unit ? ' ' + unit : '')} />} />
    </details>
  );
}
