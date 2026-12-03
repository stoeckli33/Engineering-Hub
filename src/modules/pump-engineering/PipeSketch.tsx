import { useState, type DragEvent } from 'react';
import { Button } from '../../components/Button';
import type { Boundary, HydraulicProject, LossKind, PipeSegment } from './model';
import { finite } from './specialHydraulics';
import { formatNumber } from './units';

const boundaryNames: Record<Boundary['kind'], string> = {
  'open-tank': 'Offener Behälter', 'closed-tank': 'Druckbehälter',
  'pipe-section': 'Rohrquerschnitt', 'free-jet': 'Freier Strahl',
};

function FittingSymbol({ kind }: { kind: LossKind }) {
  return <svg viewBox="0 0 28 16" aria-hidden="true">
    {['gate', 'ball-valve', 'check-valve', 'stop-valve'].includes(kind) ? <path d="M2 8h4m16 0h4M6 3v10L22 3v10Z" />
      : kind.startsWith('elbow') ? <path d="M2 13h12V3h12" />
        : kind.startsWith('tee') ? <path d="M2 11h24M14 11V3" />
          : <path d="M2 8h24m-16-4h8v8h-8Z" />}
  </svg>;
}

export function PipeSketch({ project, onMove, onEdit }: {
  project: HydraulicProject;
  onMove: (id: string, side: PipeSegment['side'], before?: string) => void;
  onEdit: (id: string) => void;
}) {
  const { pipes, layout, inlet, outlet, resistance } = project;
  const loop = layout === 'closed-loop';
  const [dragging, setDragging] = useState<string>();
  const [target, setTarget] = useState<string>();

  function dropArea(key: string, suction: boolean, before?: string) {
    return {
      'data-drop-active': key === target,
      onDragOver(event: DragEvent<HTMLElement>) {
        if (!dragging) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'move';
        setTarget(key);
      },
      onDrop(event: DragEvent<HTMLElement>) {
        if (!dragging) return;
        event.preventDefault();
        event.stopPropagation();
        const pipe = pipes.find(({ id }) => id === dragging);
        if (pipe) onMove(pipe.id, suction ? 'suction' : pipe.side === 'suction' ? 'discharge' : pipe.side, before);
        setDragging(undefined);
        setTarget(undefined);
      },
    };
  }

  function lane(suction: boolean) {
    const label = suction ? 'Vor der Pumpe · Saugseite' : 'Nach der Pumpe · Druckseite';
    const sections = pipes.filter((pipe) => (pipe.side === 'suction') === suction);
    return (
      <div className="pipe-sketch-lane" data-side={suction ? 'suction' : 'discharge'} {...dropArea(label, suction)}>
        <strong>{label}</strong>
        {sections.length === 0 && <p className="field-description">Hierher ziehen, um einen Abschnitt einzufügen.</p>}
        <ol className="pipe-sketch-path" aria-label={label}>{sections.map((pipe) => {
          const index = pipes.indexOf(pipe);
          const lumped = pipe.enabled && suction && resistance.suctionPercent !== undefined;
          return <li key={pipe.id} className="pipe-sketch-segment" data-excluded={!pipe.enabled || lumped} draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', pipe.id);
              setDragging(pipe.id);
            }} onDragEnd={() => { setDragging(undefined); setTarget(undefined); }}
            {...dropArea(pipe.id, suction, pipe.id)}>
            <strong>Abschnitt {index + 1} · {pipe.name || 'Rohrabschnitt'}</strong>
            <span>{finite(pipe.length) ? `${formatNumber(pipe.length)} m` : 'Länge offen'} · {finite(pipe.diameter) ? `Ø ${formatNumber(pipe.diameter * 1000)} mm` : 'Durchmesser offen'}</span>
            {(finite(pipe.startElevation) || finite(pipe.endElevation)) && <span>Höhen {finite(pipe.startElevation) ? `${formatNumber(pipe.startElevation)} m` : '–'} → {finite(pipe.endElevation) ? `${formatNumber(pipe.endElevation)} m` : '–'}</span>}
            {(!pipe.enabled || lumped) && <span>{lumped ? 'Saugverlust pauschal' : 'Deaktiviert'}</span>}
            {pipe.fittings.length > 0 && <ul>{pipe.fittings.map((item) => <li key={item.id} data-excluded={!item.enabled}>
              <FittingSymbol kind={item.kind} /><span>{finite(item.count) ? `${item.count} × ` : ''}{item.name || 'Einbau'}{item.enabled ? '' : ' (deaktiviert)'}</span>
            </li>)}</ul>}
            <Button variant="secondary" onClick={() => onEdit(pipe.id)} aria-label={`Abschnitt ${index + 1} bearbeiten`}>Bearbeiten</Button>
          </li>;
        })}</ol>
        {dragging && sections.length > 0 && <div className="pipe-sketch-end" {...dropArea(`${label}-end`, suction)}>Am Ende einfügen</div>}
      </div>
    );
  }

  return (
    <figure className="pipe-sketch">
      <figcaption className="panel-title">Rohrnetzskizze</figcaption>
      <p className="field-description">Ziehe Abschnitte vor oder hinter die Pumpe. Unter «Bearbeiten» lässt sich die Anlagenseite auch auswählen. Dort stehen Anfangs- und Endhöhe.</p>
      <div className="pipe-sketch-flow">
        <div className="pipe-sketch-node">{loop ? 'Beginn Kreislauf' : `Eintritt · ${boundaryNames[inlet.kind]}`}</div>
        {lane(true)}
        <div className="pipe-sketch-node"><span aria-hidden="true">◉</span> Pumpe</div>
        {lane(false)}
        <div className="pipe-sketch-node">{loop ? '↻ Zurück zum Anfang' : `Austritt · ${boundaryNames[outlet.kind]}`}</div>
      </div>
    </figure>
  );
}
