import { Children, useId, type ReactNode } from 'react';
import type { DevelopmentStatus } from '../app/toolRegistryTypes';
import { PageHeading } from '../components/PageLayout';
import { StatusBadge } from '../components/StatusBadge';

const sectionLabels = {
  inputs: 'Eingabeparameter',
  settings: 'Berechnungseinstellungen',
  results: 'Ergebnisse',
  charts: 'Diagramme',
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
  slots?: ToolPageSlots;
  children?: ReactNode;
}

export function ToolPage({ title, description, status, slots, children }: ToolPageProps) {
  const pageId = useId();
  const sections = Object.keys(sectionLabels) as Slot[];

  return (
    <div className="tool-page">
      <PageHeading title={title} description={description} />
      {status && <StatusBadge status={status} />}
      {sections.map((slot) => {
        const content = slots?.[slot];
        if (Children.toArray(content).length === 0) return null;

        const titleId = `${pageId}-${slot}`;

        return (
          <section className="tool-section" key={slot} aria-labelledby={titleId}>
            <h2 className="tool-section-title" id={titleId}>{sectionLabels[slot]}</h2>
            {content}
          </section>
        );
      })}
      {children}
    </div>
  );
}
