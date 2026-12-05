import { createContext, useContext } from 'react';

export interface FieldIssue {
  message: string;
  fields?: readonly string[];
}

export const ValidationFields = createContext<readonly FieldIssue[]>([]);

export function useValidationFields() {
  const issues = useContext(ValidationFields);
  return {
    error: (field: string) => issues.find((issue) => issue.fields?.includes(field))?.message,
    has: (prefix: string) => issues.some((issue) => issue.fields?.some((field) => field.startsWith(prefix))),
  };
}
