import { useState } from 'react';
import { Button } from '../../components/Button';
import { InputSection, SelectField } from '../../components/FormFields';
import { ResultCard } from '../../components/ToolContent';
import { solveInverse } from './inverse';
import type { HydraulicProject } from './model';
import { QuantityField } from './QuantityField';
import { formatNumber as fmt, units } from './units';

export function InversePanel({ project, onChange }: { project: HydraulicProject; onChange: (project: HydraulicProject) => void }) {
  const [options, setOptions] = useState<{ head?: number; minimum?: number; maximum?: number }>({ minimum: 0 });
  const [target, setTarget] = useState('');
  const property = target.startsWith('roughness:') ? 'roughness' : 'diameter';
  const pipeId = target ? target.slice(target.indexOf(':') + 1) : undefined;
  const [active, setActive] = useState(false);
  const solution = active ? solveInverse(project, { ...options, pipeId, property }) : undefined;
  const chosen = pipeId ? units.length : units.flow;

  return (
    <details className="pump-disclosure" onToggle={(event) => setActive(event.currentTarget.open)}>
      <summary>Optional · Volumenstrom, Durchmesser oder Rauheit aus Förderhöhe</summary>
      <div className="pump-stack">
        <p className="field-description">Beispiel: Eine Pumpe liefert 10 m Förderhöhe. Diese Rechnung sucht den Volumenstrom, bei dem die modellierte Anlage 10 m benötigt. Du kannst stattdessen den Durchmesser oder die Rauheit eines Abschnitts suchen. Das Projekt übernimmt das Ergebnis erst auf deine Bestätigung.</p>
        <InputSection title="Förderhöhe und Suchbereich" description="Minimum und Maximum geben vor, in welchem Bereich nach dem passenden Wert gesucht wird. Für reine Schwerkraftförderung kann die Pumpenförderhöhe 0 m sein.">
          <SelectField label="Gesuchte Grösse aus Förderhöhe" value={target} onChange={(event) => { setTarget(event.currentTarget.value); setOptions({ head: options.head }); }}>
            <option value="">Volumenstrom Q</option>
            {project.resistance.mode === 'sections' && project.pipes.filter((pipe) => pipe.enabled).flatMap((pipe) => [
              <option key={`diameter:${pipe.id}`} value={`diameter:${pipe.id}`}>Durchmesser · {pipe.name}</option>,
              ...(pipe.frictionMode === 'auto' ? [<option key={`roughness:${pipe.id}`} value={`roughness:${pipe.id}`}>Rauheit · {pipe.name}</option>] : []),
            ])}
          </SelectField>
          <QuantityField label="Zielhöhe H" value={options.head} units={units.length} onValue={(head) => setOptions({ ...options, head })} />
          <QuantityField label="Untere Suchgrenze" value={options.minimum} units={chosen} onValue={(minimum) => setOptions({ ...options, minimum })} />
          <QuantityField label="Obere Suchgrenze" value={options.maximum} units={chosen} onValue={(maximum) => setOptions({ ...options, maximum })} />
        </InputSection>
        {solution?.root ? <>
          <ResultCard label={pipeId ? property === 'roughness' ? 'Absolute Rauheit k' : 'Rohrinnendurchmesser D' : 'Volumenstrom Q'} value={fmt(solution.root.value * (pipeId ? 1000 : 3600))} unit={pipeId ? 'mm' : 'm³/h'} />
          <p>Bisektion · {solution.root.iterations} Iterationen · Bilanzrest {fmt(solution.root.residual)} m</p>
          <Button variant="secondary" onClick={() => {
            const { value } = solution.root;
            onChange(pipeId ? { ...project, pipes: project.pipes.map((pipe) => pipe.id === pipeId ? { ...pipe, [property]: value } : pipe) } : { ...project, flow: value });
          }}>Ergebnis in die Anlage übernehmen</Button>
        </> : <p>{solution?.message}</p>}
      </div>
    </details>
  );
}
