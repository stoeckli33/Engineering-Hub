import { useId, type ComponentProps, type ReactNode } from 'react';

interface FieldText {
  label: string;
  description?: string;
  error?: string;
}

interface FieldProps extends FieldText {
  className: 'input-field' | 'select-field';
  id?: string;
  describedBy?: string;
  children: (attributes: { id: string; 'aria-describedby'?: string }) => ReactNode;
}

function Field({ className, id, label, description, error, describedBy, children }: FieldProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const descriptionId = description ? `${controlId}-description` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const descriptionIds = [describedBy, descriptionId, errorId].filter(Boolean).join(' ');

  return (
    <div className={className}>
      <label className="field-label" htmlFor={controlId}>{label}</label>
      {children({ id: controlId, 'aria-describedby': descriptionIds || undefined })}
      {description && <div className="field-description" id={descriptionId}>{description}</div>}
      {error && <div className="field-error" id={errorId}>{error}</div>}
    </div>
  );
}

type InputFieldProps = ComponentProps<'input'> & FieldText;

export function InputField({
  id,
  label,
  description,
  error,
  className,
  'aria-describedby': describedBy,
  ...props
}: InputFieldProps) {
  return (
    <Field
      className="input-field"
      id={id}
      label={label}
      description={description}
      error={error}
      describedBy={describedBy}
    >
      {(attributes) => (
        <input
          {...props}
          {...attributes}
          className={className ? `field-control ${className}` : 'field-control'}
          aria-invalid={error ? true : props['aria-invalid']}
        />
      )}
    </Field>
  );
}

type SelectFieldProps = ComponentProps<'select'> & FieldText;

export function SelectField({
  id,
  label,
  description,
  error,
  className,
  'aria-describedby': describedBy,
  children,
  ...props
}: SelectFieldProps) {
  return (
    <Field
      className="select-field"
      id={id}
      label={label}
      description={description}
      error={error}
      describedBy={describedBy}
    >
      {(attributes) => (
        <select
          {...props}
          {...attributes}
          className={className ? `field-control ${className}` : 'field-control'}
          aria-invalid={error ? true : props['aria-invalid']}
        >
          {children}
        </select>
      )}
    </Field>
  );
}

interface InputSectionProps {
  title: string;
  description?: string;
  disabled?: boolean;
  children: ReactNode;
}

export function InputSection({ title, description, disabled, children }: InputSectionProps) {
  const descriptionId = useId();

  return (
    <fieldset className="input-section" disabled={disabled} aria-describedby={description ? descriptionId : undefined}>
      <legend>{title}</legend>
      {description && <p className="field-description" id={descriptionId}>{description}</p>}
      {children}
    </fieldset>
  );
}
