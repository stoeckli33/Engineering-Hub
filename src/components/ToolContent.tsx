import type { ComponentProps, ReactNode } from 'react';

interface ResultCardProps {
  label: string;
  value: ReactNode;
  unit?: string;
}

export function ResultCard({ label, value, unit }: ResultCardProps) {
  return (
    <dl className="result-card">
      <dt className="result-label">{label}</dt>
      <dd className="result-value">{value}{unit && <> {unit}</>}</dd>
    </dl>
  );
}

interface PanelProps {
  title?: string;
  children: ReactNode;
}

export function FormulaBlock({ title, children }: PanelProps) {
  return (
    <figure className="formula-block">
      {title && <figcaption className="panel-title">{title}</figcaption>}
      <div className="formula-content">{children}</div>
    </figure>
  );
}

export function ChartPanel({ title, children }: PanelProps) {
  return (
    <figure className="chart-panel">
      {title && <figcaption className="panel-title">{title}</figcaption>}
      {children}
    </figure>
  );
}

interface DataTableProps extends ComponentProps<'table'> {
  caption?: string;
}

export function DataTable({ caption, children, ...props }: DataTableProps) {
  return (
    <div className="data-table">
      <table {...props}>
        {caption && <caption>{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export function WarningBox({ title, children }: PanelProps) {
  return (
    <aside className="warning-box">
      {title && <p className="warning-title"><strong>{title}</strong></p>}
      {children}
    </aside>
  );
}
