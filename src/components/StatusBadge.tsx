import { statusLabels, type DevelopmentStatus } from '../app/toolRegistryTypes';

export function StatusBadge({ status, id }: { status: DevelopmentStatus; id?: string }) {
  return <span className={`status-badge status-${status}`} id={id}>{statusLabels[status]}</span>;
}
