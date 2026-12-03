import { Fragment } from 'react';
import type { Boundary, HydraulicProject, LossKind } from './model';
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

export function PipeSketch({ project }: { project: HydraulicProject }) {
  const { pipes, layout, inlet, outlet, resistance } = project;
  const loop = layout === 'closed-loop';
  const pumpBefore = pipes.findIndex((pipe) => pipe.enabled && pipe.side !== 'suction');
  const pump = <li className="pipe-sketch-node"><span aria-hidden="true">◉</span> Pumpe</li>;

  return (
    <figure className="pipe-sketch">
      <figcaption className="panel-title">Rohrnetzskizze</figcaption>
      <p className="pump-description">Die Elemente folgen der Reihenfolge der Rohrabschnitte. Längen und Durchmesser sind beschriftet. Die Skizze ist schematisch.</p>
      <ol className="pipe-sketch-path" aria-label="Strömungsweg">
        <li className="pipe-sketch-node">{loop ? 'Beginn Kreislauf' : `Eintritt · ${boundaryNames[inlet.kind]}`}</li>
        {pipes.map((pipe, index) => {
          const lumped = pipe.enabled && pipe.side === 'suction' && resistance.suctionPercent !== undefined;
          return <Fragment key={pipe.id}>
            {index === pumpBefore && pump}
            <li className="pipe-sketch-segment" data-excluded={!pipe.enabled || lumped}>
              <strong>Abschnitt {index + 1} · {pipe.name || 'Rohrabschnitt'}</strong>
              <span>{pipe.length === undefined || !Number.isFinite(pipe.length) ? 'Länge offen' : `${formatNumber(pipe.length)} m`} · {pipe.diameter === undefined || !Number.isFinite(pipe.diameter) ? 'Durchmesser offen' : `Ø ${formatNumber(pipe.diameter * 1000)} mm`}</span>
              {(!pipe.enabled || lumped) && <span>{lumped ? 'Saugverlust pauschal' : 'Deaktiviert'}</span>}
              {pipe.fittings.length > 0 && <ul>{pipe.fittings.map((item) => <li key={item.id} data-excluded={!item.enabled}>
                <FittingSymbol kind={item.kind} /><span>{item.count !== undefined && Number.isFinite(item.count) ? `${item.count} × ` : ''}{item.name || 'Einbau'}{item.enabled ? '' : ' (deaktiviert)'}</span>
              </li>)}</ul>}
            </li>
          </Fragment>;
        })}
        {pumpBefore === -1 && pump}
        <li className="pipe-sketch-node">{loop ? '↻ Zurück zum Anfang' : `Austritt · ${boundaryNames[outlet.kind]}`}</li>
      </ol>
    </figure>
  );
}
