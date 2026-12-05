import { useId } from 'react';
import { Link } from 'react-router';
import type { CategoryEntry, RegistryEntry, ToolEntry } from '../app/toolRegistryTypes';
import { StatusBadge } from './StatusBadge';

export function CategoryCard({ entry, heading }: { entry: CategoryEntry; heading?: 'h2' | 'h3' }) {
  return <OverviewCard entry={entry} heading={heading} />;
}

export function ToolCard({ entry, heading }: { entry: ToolEntry; heading?: 'h2' | 'h3' }) {
  return <OverviewCard entry={entry} heading={heading} />;
}

function OverviewCard({ entry, heading: Title = 'h2' }: { entry: RegistryEntry; heading?: 'h2' | 'h3' }) {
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
        <Title className="card-title" id={titleId}>{entry.title}</Title>
        {entry.description && <p className="card-description" id={descriptionId}>{entry.description}</p>}
        {entry.status && <span className="visually-hidden" id={statusId}><StatusBadge status={entry.status} /></span>}
      </div>
    </Link>
  );
}
