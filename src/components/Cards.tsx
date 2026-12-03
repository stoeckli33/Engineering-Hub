import { useId } from 'react';
import { Link } from 'react-router';
import type { CategoryEntry, RegistryEntry, ToolEntry } from '../app/toolRegistryTypes';
import { StatusBadge } from './StatusBadge';

export function CategoryCard({ entry }: { entry: CategoryEntry }) {
  return <OverviewCard entry={entry} />;
}

export function ToolCard({ entry }: { entry: ToolEntry }) {
  return <OverviewCard entry={entry} />;
}

function OverviewCard({ entry }: { entry: RegistryEntry }) {
  const cardId = useId();
  const className = entry.kind === 'tool' ? 'overview-card is-tool' : 'overview-card';
  const titleId = `${cardId}-title`;
  const descriptionId = entry.description ? `${cardId}-description` : undefined;
  const statusId = entry.status ? `${cardId}-status` : undefined;
  const descriptionIds = [descriptionId, statusId].filter(Boolean).join(' ');

  return (
    <Link
      className={className}
      to={entry.path}
      aria-labelledby={titleId}
      aria-describedby={descriptionIds || undefined}
    >
      {entry.icon && (
        <span className="card-icon" aria-hidden="true">
          {entry.icon}
        </span>
      )}
      <div className="card-content">
        <h2 className="card-title" id={titleId}>{entry.title}</h2>
        {entry.description && <p className="card-description" id={descriptionId}>{entry.description}</p>}
        {entry.status && <span className="visually-hidden" id={statusId}><StatusBadge status={entry.status} /></span>}
      </div>
    </Link>
  );
}
