import { createContext, useContext } from 'react';
import type { AnalysisIssue } from './hydraulics';

export const ValidationFields = createContext<readonly AnalysisIssue[]>([]);

export function useValidationFields() {
  const issues = useContext(ValidationFields);
  return {
    error: (field: string) => issues.find((issue) => issue.fields?.includes(field))?.message,
    has: (prefix: string) => issues.some((issue) => issue.fields?.some((field) => field.startsWith(prefix))),
  };
}
