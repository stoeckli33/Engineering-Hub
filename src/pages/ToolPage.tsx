import { Children, useId, type ReactNode } from 'react';
import type { DevelopmentStatus } from '../app/toolRegistryTypes';
import { PageHeading } from '../components/PageLayout';
import { StatusBadge } from '../components/StatusBadge';

const sectionLabels = {
  inputs: 'Eingabeparameter',
  settings: 'Berechnungseinstellungen',
  results: 'Ergebnisse',
  charts: 'Diagramme',
  advanced: 'Weitere Berechnungen',
  tables: 'Tabellen',
  formulas: 'Formeln und Berechnungswege',
  warnings: 'Warnungen und Plausibilitätsprüfungen',
  sources: 'Quellen',
  importActions: 'Import',
  exportActions: 'Export',
};

type Slot = keyof typeof sectionLabels;

export type ToolPageSlots = Partial<Record<Slot, ReactNode>>;

interface ToolPageProps {
  title?: string;
  description?: string;
  status?: DevelopmentStatus;
  className?: string;
  introduction?: ReactNode;
  slots?: ToolPageSlots;
  children?: ReactNode;
  sidebar?: ReactNode;
}

export function ToolPage({ title, description, status, className, introduction, slots, children, sidebar }: ToolPageProps) {
  const pageId = useId();
  const sections = Object.keys(sectionLabels) as Slot[];

  const contents = sections.map((slot) => {
        const content = slots?.[slot];
        if (Children.toArray(content).length === 0) return null;

        const titleId = `${pageId}-${slot}`;

        return (
          <section className="tool-section" key={slot} aria-labelledby={titleId}>
            <h2 className="tool-section-title" id={titleId}>{sectionLabels[slot]}</h2>
            {content}
          </section>
        );
  });

  return (
    <div className={className ? 'tool-page ' + className : 'tool-page'}>
      <PageHeading title={title} description={description} />
      {status && <StatusBadge status={status} />}
      {introduction}
      {sidebar ? <div className="tool-columns"><div className="tool-sections">{contents}</div><aside>{sidebar}</aside></div> : contents}
      {children}
    </div>
  );
}
