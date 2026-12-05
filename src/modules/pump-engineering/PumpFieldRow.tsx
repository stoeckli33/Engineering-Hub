import { createContext, useId, type ReactNode } from 'react';
import { useValidationFields } from './validationFields';

export const RowFeedback = createContext<ReadonlyMap<string, string> | undefined>(undefined);

export function PumpFieldRow({ fields = [], children }: { fields?: readonly string[]; children: ReactNode }) {
  const id = useId();
  const validation = useValidationFields();
  const messages = new Map<string, string>();
  const idsByField = new Map<string, string>();

  for (const field of fields) {
    const message = validation.error(field);
    if (!message) continue;
    const messageId = messages.get(message) ?? `${id}-${messages.size}`;
    messages.set(message, messageId);
    idsByField.set(field, messageId);
  }

  return <RowFeedback.Provider value={idsByField}>
    <div className="pump-field-row">
      <div className="pump-field-row-controls">{children}</div>
      {messages.size > 0 && <div className="pump-row-feedback" aria-live="polite">
        {[...messages].map(([message, messageId]) => <p className="field-error" id={messageId} key={messageId}>{message}</p>)}
      </div>}
    </div>
  </RowFeedback.Provider>;
}
