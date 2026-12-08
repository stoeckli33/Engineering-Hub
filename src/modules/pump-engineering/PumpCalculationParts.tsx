import { useState } from 'react';
import { CalculationValues, type CalculationState } from '../../components/CalculationTemplate';
import { FormulaPanel } from '../../components/FormulaPanel';
import { SelectField } from '../../components/FormFields';
import { hydraulicFormulas } from './formulas';
import type { PumpPoint } from './pumpCharacteristics';
import { formatNumber } from './units';

export function PumpFormulas({ ids, title = 'Formeln und Beschreibung' }: { ids: readonly string[]; title?: string }) {
  return <FormulaPanel compact groups={hydraulicFormulas.filter(({ id }) => ids.includes(id))} title={title} />;
}

export type PumpValue = readonly [label: string, value: number | undefined, unit: string, primary?: boolean];
export function PumpValues({ values, state = 'valid' }: { values: readonly PumpValue[]; state?: CalculationState }) {
  return <CalculationValues format={formatNumber} state={state} values={values.map(([label, value, unit, primary]) => ({ label, value, unit, primary }))} />;
}

export type PointSource = 'soll' | 'ist' | 'bep' | 'manual';
export type PumpSources = Partial<Record<Exclude<PointSource, 'manual'>, PumpPoint>>;

export const sourceLabels = { soll: 'Soll-Betriebspunkt', ist: 'Ist-Betriebspunkt', bep: 'BEP', manual: 'Manuelle Eingabe' } as const;

export function PointSourceField({ value, sources, hasProjectFlow, onChange }: {
  value: PointSource; sources: PumpSources; hasProjectFlow?: boolean; onChange: (value: PointSource) => void;
}) {
  return <SelectField label="Datenquelle" value={value} onChange={(event) => onChange(event.currentTarget.value as PointSource)}>
    {(Object.keys(sourceLabels) as PointSource[]).map((key) => {
      const available = key === 'manual' || sources[key] || (key === 'soll' && hasProjectFlow);
      return <option key={key} value={key} disabled={!available && key !== value}>
        {sourceLabels[key]}{available ? '' : ' · offen'}
      </option>;
    })}
  </SelectField>;
}

export function useOverrides<Key extends string>() {
  const [overrides, setOverrides] = useState<Partial<Record<Key, number | undefined>>>({});
  return {
    value: (key: Key, fallback?: number) => key in overrides ? overrides[key] : fallback,
    hasOverride: (key: Key) => key in overrides,
    description: (key: Key, fallback?: number, label = 'Projekt') =>
      key in overrides || fallback === undefined ? undefined : 'Übernommen aus ' + label + ' · manuell änderbar.',
    set: (key: Key, value: number | undefined) => setOverrides((current) => ({ ...current, [key]: value })),
    clear: (...keys: Key[]) => setOverrides((current) => {
      const next = { ...current };
      for (const key of keys) delete next[key];
      return next;
    }),
    reset: () => setOverrides({}),
  };
}
