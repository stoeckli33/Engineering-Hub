import { useState, type DragEvent } from 'react';
import { Button } from '../../components/Button';
import { FittingSymbol } from './HydraulicSymbols';
import type { SystemResult } from './hydraulics';
import type { Boundary, HydraulicProject, PipeSegment } from './model';
import { finite } from './specialHydraulics';
import { TechnicalVisual } from './TechnicalVisual';
import { formatNumber } from './units';

const boundaryNames: Record<Boundary['kind'], string> = {
  'open-tank': 'Offener Behälter', 'closed-tank': 'Druckbehälter',
  'pipe-section': 'Rohrquerschnitt', 'free-jet': 'Freier Strahl',
};

export function PipeSketch({ project, result, onMove, onEdit }: {
  project: HydraulicProject;
  result?: SystemResult;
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
          const data = result?.pipes.find(({ id }) => id === pipe.id);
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
            {data && <span>v {formatNumber(data.velocity)} m/s · Hᵥ {formatNumber(data.lossHead)} m</span>}
            {pipe.fittings.length > 0 && <ul>{pipe.fittings.map((item) => {
              const zeta = data?.fittings.find(({ id }) => id === item.id)?.zeta ?? (item.method === 'zeta' ? item.value : undefined);
              return <li key={item.id} data-excluded={!item.enabled}>
                <FittingSymbol kind={item.kind} /><span>{finite(item.count) ? `${item.count} × ` : ''}{item.name || 'Einbau'}
                  {item.enabled && finite(zeta) ? ' · ζ ' + formatNumber(zeta) : ''}{item.enabled ? '' : ' (deaktiviert)'}</span>
              </li>;
            })}</ul>}
            <Button variant="secondary" onClick={() => onEdit(pipe.id)} aria-label={`Abschnitt ${index + 1} bearbeiten`}>Bearbeiten</Button>
          </li>;
        })}</ol>
        {dragging && sections.length > 0 && <div className="pipe-sketch-end" {...dropArea(`${label}-end`, suction)}>Am Ende einfügen</div>}
      </div>
    );
  }

  return (
    <TechnicalVisual id="pipeOrder">
      <div className="pipe-sketch">
      <p className="field-description">Ziehe Abschnitte vor oder hinter die Pumpe. Unter «Bearbeiten» lässt sich die Anlagenseite auch auswählen. Dort stehen Anfangs- und Endhöhe.</p>
      <div className="pipe-sketch-flow">
        <div className="pipe-sketch-node">{loop ? 'Beginn Kreislauf' : `Eintritt · ${boundaryNames[inlet.kind]}`}</div>
        {lane(true)}
        <div className="pipe-sketch-node"><span aria-hidden="true">◉</span> Pumpe</div>
        {lane(false)}
        <div className="pipe-sketch-node">{loop ? '↻ Zurück zum Anfang' : `Austritt · ${boundaryNames[outlet.kind]}`}</div>
      </div>
      </div>
    </TechnicalVisual>
  );
}
