import { useId, useState } from 'react';
import { InputField, SelectField } from './FormFields';
import { formatNumber, fromSI, parseDecimal, toSI, type Unit } from '../lib/quantity';
import { useValidationFields } from './validationFields';

interface QuantityFieldProps {
  label: string;
  value: number | undefined;
  onValue: (value: number | undefined) => void;
  units?: readonly Unit[];
  description?: string;
  field?: string;
  parse?: typeof parseDecimal;
  feedbackId?: string;
  wideFeedback?: boolean;
  showFixedUnit?: boolean;
}

export function QuantityField({ label, value, onValue, units = [], description, field, parse = parseDecimal,
  feedbackId, wideFeedback, showFixedUnit }: QuantityFieldProps) {
  const validation = useValidationFields();
  const id = useId();
  const [unitLabel, setUnitLabel] = useState(units[0]?.label);
  const [draft, setDraft] = useState<{ unit: string | undefined; value: number | undefined; text: string }>();
  const [editing, setEditing] = useState(false);
  const unit = units.find((candidate) => candidate.label === unitLabel) ?? units[0];
  const invalid = value !== undefined && !Number.isFinite(value);
  const displayValue = invalid ? undefined : value === undefined || !unit ? value : fromSI(value, unit);
  const currentDraft = draft && Object.is(draft.value, value) && draft.unit === unit?.label ? draft : undefined;
  const editableText = currentDraft?.text ?? (displayValue === undefined ? '' : String(displayValue));
  const text = editing || invalid ? editableText : displayValue === undefined ? '' : formatNumber(displayValue);
  const error = invalid ? 'Gib eine gültige Zahl ein.' : field ? validation.error(field) : undefined;
  const fixedUnit = showFixedUnit && units.length === 1;
  const hasUnitColumn = fixedUnit || units.length > 1;
  const spansQuantity = wideFeedback && hasUnitColumn;
  const descriptionId = spansQuantity && description ? `${id}-hint` : undefined;
  const errorId = feedbackId ?? (spansQuantity && error ? `${id}-issue` : undefined);

  const input = (
    <InputField
      label={units.length === 1 && !fixedUnit ? `${label} (${unit?.label})` : label}
      description={spansQuantity ? undefined : description}
      inputMode="decimal"
      value={text}
      error={errorId ? undefined : error}
      aria-invalid={error || feedbackId ? true : undefined}
      aria-describedby={[descriptionId, errorId, fixedUnit ? `${id}-unit` : undefined].filter(Boolean).join(' ') || undefined}
      onFocus={() => setEditing(true)}
      onBlur={() => {
        setEditing(false);
        if (!invalid) setDraft(undefined);
      }}
      onChange={(event) => {
        const inputText = event.currentTarget.value;
        const number = parse(inputText);
        const converted = number === undefined || !unit ? number : toSI(number, unit);
        setDraft({ unit: unit?.label, value: converted, text: inputText });
        onValue(converted);
      }}
    />
  );

  if (!hasUnitColumn) return input;

  return (
    <div className="quantity-controls">
      {input}
      {fixedUnit ? <div className="select-field fixed-quantity-unit">
        <span className="field-label">Einheit</span>
        <span className="field-control" id={`${id}-unit`}>{unit?.label}</span>
      </div> : <SelectField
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
      </SelectField>}
      {descriptionId && <div className="field-description" id={descriptionId}>{description}</div>}
      {errorId && !feedbackId && <div className="field-error" id={errorId}>{error}</div>}
    </div>
  );
}
