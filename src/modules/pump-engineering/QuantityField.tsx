import { useState } from 'react';
import { InputField, SelectField } from '../../components/FormFields';
import { formatNumber, fromSI, parseDecimal, toSI } from './units';
import { useValidationFields } from './validationFields';

interface DisplayUnit {
  label: string;
  factor: number;
  offset?: number;
}

interface QuantityFieldProps {
  label: string;
  value: number | undefined;
  onValue: (value: number | undefined) => void;
  units?: readonly DisplayUnit[];
  description?: string;
  field?: string;
}

export function QuantityField({ label, value, onValue, units = [], description, field }: QuantityFieldProps) {
  const validation = useValidationFields();
  const [unitLabel, setUnitLabel] = useState(units[0]?.label);
  const [draft, setDraft] = useState<{ unit: string | undefined; value: number | undefined; text: string }>();
  const [editing, setEditing] = useState(false);
  const unit = units.find((candidate) => candidate.label === unitLabel) ?? units[0];
  const invalid = value !== undefined && !Number.isFinite(value);
  const displayValue = invalid ? undefined : value === undefined || !unit ? value : fromSI(value, unit);
  const currentDraft = draft && Object.is(draft.value, value) && draft.unit === unit?.label ? draft : undefined;
  const editableText = currentDraft?.text ?? (displayValue === undefined ? '' : String(displayValue));
  const text = editing || invalid ? editableText : displayValue === undefined ? '' : formatNumber(displayValue);

  const input = (
    <InputField
      label={units.length === 1 ? `${label} (${unit?.label})` : label}
      description={description}
      inputMode="decimal"
      value={text}
      error={invalid ? 'Gib eine gültige Zahl ein.' : field ? validation.error(field) : undefined}
      onFocus={() => setEditing(true)}
      onBlur={() => {
        setEditing(false);
        if (!invalid) setDraft(undefined);
      }}
      onChange={(event) => {
        const inputText = event.currentTarget.value;
        const number = parseDecimal(inputText);
        const converted = number === undefined || !unit ? number : toSI(number, unit);
        setDraft({ unit: unit?.label, value: converted, text: inputText });
        onValue(converted);
      }}
    />
  );

  if (units.length < 2) return input;

  return (
    <div className="pump-quantity-controls">
      {input}
      <SelectField
        label="Einheit"
        aria-label={`Einheit für ${label}`}
        value={unit?.label}
        onChange={(event) => {
          const selectedUnit = event.currentTarget.value;
          setDraft(invalid && currentDraft ? { ...currentDraft, unit: selectedUnit } : undefined);
          setUnitLabel(selectedUnit);
        }}
      >
        {units.map(({ label: option }) => <option key={option}>{option}</option>)}
      </SelectField>
    </div>
  );
}
