import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Button } from '../../components/Button';
import { effectivePipeElevationChange } from '../../hydraulics/elevation';
import { effectivePipeDiameter, pipeDimensionRecord } from '../../hydraulics/pipeReferenceValues';
import { FittingSymbol, PumpSymbol } from './HydraulicSymbols';
import { hasBranchingConnections } from './hydraulics';
import { isLumpedSuctionActive, type HydraulicProject, type PipeSegment } from './model';
import { finite } from './specialHydraulics';
import { TechnicalVisual } from './TechnicalVisual';
import { formatNumber } from './units';
import './pipe-layout.css';

export function PipeSketch({ project, selectedId, editorId, conflicts, onMove, onEdit }: {
  project: HydraulicProject;
  selectedId?: string;
  editorId: string;
  conflicts: ReadonlySet<string>;
  onMove?: (id: string, side: PipeSegment['side'], before?: string) => void;
  onEdit: (id: string) => void;
}) {
  const { pipes, resistance } = project;
  const hasBranches = hasBranchingConnections(pipes);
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
    const label = suction ? 'Saugseite · zur Pumpe' : 'Druckseite · von der Pumpe';
    const destination = suction ? 'nach der Pumpe' : 'vor der Pumpe';
    const sections = pipes.filter((pipe) => (pipe.side === 'suction') === suction);
    return (
      <div className="pipe-sketch-lane" data-side={side} role="group" aria-label={label} {...dropArea(side, suction)}>
        <h5>{label}</h5>
        {!sections.length && <p className="field-description pipe-sketch-empty">{dragging ? 'Abschnitt hier ablegen' : 'Kein Abschnitt'}</p>}
        {sections.length > 0 && <ol className="pipe-sketch-path" aria-label={label}>{sections.map((pipe) => {
          const index = pipes.indexOf(pipe);
          const lumped = pipe.enabled && suction && isLumpedSuctionActive(resistance);
          const diameter = effectivePipeDiameter(pipe);
          const dimension = pipe.dimension?.mode === 'direct' ? undefined : pipeDimensionRecord(pipe);
          const nominal = dimension?.dn ? `DN ${dimension.dn}` : dimension?.nps ? `NPS ${dimension.nps}"` : undefined;
          const elevation = effectivePipeElevationChange(pipe);
          return <li key={pipe.id} className="pipe-sketch-segment" data-excluded={!pipe.enabled || lumped}
            data-selected={selectedId === pipe.id} draggable={Boolean(onMove)}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', pipe.id);
              setDragging(pipe.id);
            }} onDragEnd={() => { setDragging(undefined); setTarget(undefined); }}
            {...dropArea(pipe.id, suction, pipe.id)}>
            <strong>{index + 1}. {pipe.name || 'Rohrabschnitt'}</strong>
            <span>L {finite(pipe.length) ? `${formatNumber(pipe.length)} m` : '–'} · {nominal ??
              (finite(diameter) ? `Dᵢ ${formatNumber(diameter * 1000)} mm` : 'Dᵢ –')}</span>
            <span className="pipe-sketch-direction"><span aria-hidden="true">→</span> ΔH {finite(elevation) ? `${elevation > 0 ? '+' : ''}${formatNumber(elevation)} m` : '–'}</span>
            {(pipe.startNode || pipe.endNode) && <span>Knoten {pipe.startNode || '–'} → {pipe.endNode || '–'}</span>}
            <span>{!pipe.enabled ? 'Deaktiviert' : lumped ? 'Aktiv · Saugverlust pauschal' : 'Aktiv'}</span>
            {conflicts.has(pipe.id) && <span className="field-error">Knotenverbindung prüfen</span>}
            {pipe.fittings.length > 0 && <ul aria-label="Armaturen und Formstücke">{pipe.fittings.map((item) => {
              const label = `${finite(item.count) ? `${item.count} × ` : ''}${item.name || 'Bauteil'}${item.enabled ? '' : ' (deaktiviert)'}`;
              return <li key={item.id} data-excluded={!item.enabled || item.count === 0} aria-label={label} title={label}>
                <FittingSymbol kind={item.kind} />{finite(item.count) && item.count !== 1 && <small aria-hidden="true">{item.count}</small>}
              </li>;
            })}</ul>}
            <div className="pump-actions pipe-sketch-actions">
              <Button variant="secondary" onClick={() => onEdit(pipe.id)} aria-label={`Abschnitt ${index + 1} bearbeiten`}
                aria-expanded={selectedId === pipe.id} aria-controls={selectedId === pipe.id ? editorId : undefined}>Bearbeiten</Button>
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
    <TechnicalVisual id="pipeOrder" permanent>
      <div className="pipe-sketch" ref={sketch}
        onDragLeave={(event) => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setTarget(undefined);
        }}>
        {pipes.length > 0 && <p className="field-description">{hasBranches
          ? 'Gemeinsame Knoten zeigen Abzweigungen und Zusammenführungen.'
          : 'Auf jeder Pumpenseite zeigt die Nummerierung die Strömungsreihenfolge über den Zeilenumbruch hinweg.'}</p>}
        {onMove && pipes.length > 0 && <p className="field-description">Verschiebe Abschnitte samt Bauteilen per Ziehen oder über die Schaltflächen.</p>}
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
        {project.parallelSetup && project.parallelSetup.branches.length > 0 && <div className="pipe-sketch-branches">
          <h5>Parallele Zweige</h5>
          <ul>{project.parallelSetup.branches.map((branch) => <li key={branch.id}>
            <strong>{branch.name}</strong>{branch.pipes.length > 0 &&
              <span className="field-description">{branch.pipes.map((pipe) => pipe.name || 'Rohrabschnitt').join(' → ')}</span>}
          </li>)}</ul>
        </div>}
      </div>
    </TechnicalVisual>
  );
}
