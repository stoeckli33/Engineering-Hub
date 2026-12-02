import type { ReactNode } from 'react';
import type { RegistryEntry } from '../app/toolRegistryTypes';
import { CategoryCard, ToolCard } from '../components/Cards';
import { PageHeading } from '../components/PageLayout';

interface OverviewPageProps {
  title: string;
  description?: string;
  entries: readonly RegistryEntry[];
  emptyMessage?: ReactNode;
  children?: ReactNode;
}

export function OverviewPage({
  title,
  description,
  entries,
  emptyMessage = 'Für diese Übersicht sind noch keine Einträge verfügbar.',
  children,
}: OverviewPageProps) {
  return (
    <>
      <PageHeading title={title} description={description} variant="overview" />
      {entries.length > 0 ? (
        <ul className="overview-grid" role="list">
          {entries.map((entry) => (
            <li key={entry.id}>
              {entry.kind === 'category' ? <CategoryCard entry={entry} /> : <ToolCard entry={entry} />}
            </li>
          ))}
        </ul>
      ) : (
        <div className="overview-empty">{emptyMessage}</div>
      )}
      {children}
    </>
  );
}
