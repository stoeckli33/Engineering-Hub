import type { ReactNode } from 'react';
import { formatNumber as fmt } from './units';

export const visualizations = {
  installation: { title: 'Schematische Anlagenvisualisierung' },
  pipeOrder: { title: 'Rohrnetzskizze – Reihenfolge und Einbauten' },
  pipe: { title: 'Rohrabschnitt und Strömung' },
  fitting: { title: 'Verlustelement und Bezugsquerschnitt' },
  waterfall: { title: 'Zusammensetzung der Förderhöhe', initiallyOpen: false },
  profile: { title: 'Druck- und Energiehöhenverlauf' },
  performance: { title: 'Anlagen- und Pumpenkennlinien · Q-H' },
  affinity: { title: 'Drehzahlregelung · Q-H' },
  parallel: { title: 'Kennlinie der Parallelanlage', initiallyOpen: false },
  efficiency: { title: 'Wirkungsgradkennlinie · Q-η', initiallyOpen: false },
  shaft: { title: 'Wellenleistungskennlinie · Q-P', initiallyOpen: false },
  required: { title: 'Herstellerkennlinie · Q-NPSH', initiallyOpen: false },
  triangles: { title: 'Geschwindigkeitsdreiecke' },
  powerPump: { title: 'Pumpe und Antrieb' },
  powerBalance: { title: 'Leistungsbilanz' },
  npshSuction: { title: 'Saugverhältnisse am Pumpenflansch' },
  npshCurve: { title: 'NPSH über dem Volumenstrom' },
} satisfies Record<string, VisualDefinition>;

export type VisualId = keyof typeof visualizations;
interface VisualDefinition { title: string; enabled?: boolean; initiallyOpen?: boolean }

export function TechnicalVisual({ id, children, onToggle, permanent = false }: {
  id: VisualId; children: ReactNode; onToggle?: (open: boolean) => void; permanent?: boolean;
}) {
  const { title, enabled = true, initiallyOpen = true }: VisualDefinition = visualizations[id];
  if (!enabled) return null;
  const content = <div className="technical-visual-content">{children}</div>;
  if (permanent) return <section className="technical-visual" data-visual={id} aria-label={title}>
    <h4 className="technical-visual-title">{title}</h4>
    {content}
  </section>;
  return <details className="technical-visual" data-visual={id} open={initiallyOpen} onToggle={(event) => onToggle?.(event.currentTarget.open)}>
    <summary>{title}</summary>
    {content}
  </details>;
}

export function TechnicalLabels({ values }: { values: readonly (readonly [string, number | null | undefined, string])[] }) {
  const known = values.filter(([, value]) => typeof value === 'number' && Number.isFinite(value));
  if (!known.length) return null;
  return <dl className="technical-labels">{known.map(([label, value, unit]) => (
    <div key={label}><dt>{label}</dt><dd>{fmt(value!)} {unit}</dd></div>
  ))}</dl>;
}
