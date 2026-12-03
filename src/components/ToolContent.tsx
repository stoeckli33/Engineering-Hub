import { Children, cloneElement, isValidElement, type ComponentProps, type ReactNode } from 'react';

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

type TableNode = { children?: ReactNode; colSpan?: number };

function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (isValidElement<TableNode>(node)) return textOf(node.props.children);
  return Array.isArray(node) ? node.map(textOf).join('') : '';
}

export function DataTable({ caption, children, ...props }: DataTableProps) {
  const head = Children.toArray(children).find((node) => isValidElement<TableNode>(node) && node.type === 'thead');
  const headerRow = isValidElement<TableNode>(head) ? Children.toArray(head.props.children).at(-1) : undefined;
  const columns = isValidElement<TableNode>(headerRow) ? Children.toArray(headerRow.props.children).flatMap((cell) => (
    Array.from({ length: isValidElement<TableNode>(cell) ? cell.props.colSpan ?? 1 : 1 }, () => textOf(cell))
  )) : [];
  const contents = Children.map(children, (section) => {
    if (!isValidElement<TableNode>(section) || (section.type !== 'tbody' && section.type !== 'tfoot')) return section;
    return cloneElement(section, {}, Children.map(section.props.children, (row) => {
      if (!isValidElement<TableNode>(row) || row.type !== 'tr') return row;
      let column = 0;
      return cloneElement(row, {}, Children.map(row.props.children, (cell) => {
        if (!isValidElement<TableNode>(cell) || (cell.type !== 'td' && cell.type !== 'th')) return cell;
        const label = columns[column];
        column += cell.props.colSpan ?? 1;
        if (cell.type !== 'td' || !label) return cell;
        return cloneElement(cell, {}, <>
          <span className="data-cell-label" aria-hidden="true">{label}</span>{cell.props.children}
        </>);
      }));
    }));
  });

  return (
    <div className="data-table">
      <table role="table" {...props}>
        {caption && <caption>{caption}</caption>}
        {contents}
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
