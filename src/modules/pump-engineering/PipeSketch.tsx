import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Button } from '../../components/Button';
import { FittingSymbol, PumpSymbol } from './HydraulicSymbols';
import type { SystemResult } from './hydraulics';
import type { HydraulicProject, PipeSegment } from './model';
import { finite } from './specialHydraulics';
import { TechnicalVisual } from './TechnicalVisual';
import { formatNumber } from './units';
import './pipe-layout.css';

export function PipeSketch({ project, result, onMove, onEdit }: {
  project: HydraulicProject;
  result?: SystemResult;
  onMove?: (id: string, side: PipeSegment['side'], before?: string) => void;
  onEdit: (id: string) => void;
}) {
  const { pipes, resistance } = project;
  const [dragging, setDragging] = useState<string>();
  const [target, setTarget] = useState<string>();
  const sketch = useRef<HTMLDivElement>(null);
  const focusAfterMove = useRef<string | undefined>(undefined);

  useEffect(() => {
    const id = focusAfterMove.current;
    if (!id || !sketch.current) return;

    const buttons = sketch.current.querySelectorAll<HTMLButtonElement>('button[data-pipe-move]');
    [...buttons].find((button) => button.dataset.pipeMove === id)?.focus();
    focusAfterMove.current = undefined;
  }, [pipes]);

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
        if (pipe) onMove?.(pipe.id, suction ? 'suction' : pipe.side === 'suction' ? 'discharge' : pipe.side, before);
        setDragging(undefined);
        setTarget(undefined);
      },
    };
  }

  function lane(suction: boolean) {
    const side = suction ? 'suction' : 'discharge';
    const label = suction ? 'Vor der Pumpe' : 'Nach der Pumpe';
    const destination = suction ? 'nach der Pumpe' : 'vor der Pumpe';
    const sections = pipes.filter((pipe) => (pipe.side === 'suction') === suction);
    return (
      <div className="pipe-sketch-lane" data-side={side} role="group" aria-label={label} {...dropArea(side, suction)}>
        {!sections.length && <p className="field-description pipe-sketch-empty">{dragging ? 'Abschnitt hier ablegen' : 'Kein Abschnitt'}</p>}
        {sections.length > 0 && <ol className="pipe-sketch-path" aria-label={label}>{sections.map((pipe) => {
          const index = pipes.indexOf(pipe);
          const lumped = pipe.enabled && suction && resistance.suctionPercent !== undefined;
          const data = result?.pipes.find(({ id }) => id === pipe.id);
          return <li key={pipe.id} className="pipe-sketch-segment" data-excluded={!pipe.enabled || lumped} draggable={Boolean(onMove)}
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
            <div className="pump-actions pipe-sketch-actions">
              <Button variant="secondary" onClick={() => onEdit(pipe.id)} aria-label={`Abschnitt ${index + 1} bearbeiten`}>Bearbeiten</Button>
              {onMove && <Button variant="secondary" data-pipe-move={pipe.id} aria-label={`Abschnitt ${index + 1} ${destination} platzieren`}
                onClick={() => { focusAfterMove.current = pipe.id; onMove(pipe.id, suction ? 'discharge' : 'suction'); }}>
                {suction ? 'Nach Pumpe' : 'Vor Pumpe'}
              </Button>}
            </div>
          </li>;
        })}</ol>}
        {dragging && sections.length > 0 && <div className="pipe-sketch-end" {...dropArea(`${side}-end`, suction)}>Am Ende einfügen</div>}
      </div>
    );
  }

  return (
    <TechnicalVisual id="pipeOrder">
      <div className="pipe-sketch" ref={sketch}
        onDragLeave={(event) => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setTarget(undefined);
        }}>
        {onMove && <p className="field-description">{pipes.length ? 'Verschiebe Abschnitte samt Einbauten per Ziehen oder über die Schaltfläche.' : 'Rohrabschnitte lassen sich vor und nach der Pumpe einsetzen.'}</p>}
        <div className="pipe-sketch-flow">
          {lane(true)}
          <div className="pipe-sketch-pump" data-pump-position>
            <svg viewBox="0 0 56 45" className="technical-svg" aria-hidden="true">
              <path d="M0 19H11M45 19H56" /><PumpSymbol x={28} y={19} />
            </svg>
            <strong>Pumpe</strong>
          </div>
          {lane(false)}
        </div>
      </div>
    </TechnicalVisual>
  );
}
