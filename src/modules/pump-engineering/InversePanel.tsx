import { useState } from 'react';
import { Button } from '../../components/Button';
import { CalculationStep } from '../../components/CalculationStep';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { InputSection, SelectField } from '../../components/FormFields';
import { withPipeHydraulicValue } from '../../hydraulics/pipeReferenceValues';
import { solveInverse } from './inverse';
import { CalculationTargetSketch, PipeSectionSketch } from './InstallationVisuals';
import type { HydraulicProject } from './model';
import { PumpFormulas, PumpValues } from './PumpCalculationParts';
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
  const root = solution?.root;
  const complete = options.head !== undefined && options.minimum !== undefined && options.maximum !== undefined;

  return (
    <details className="pump-disclosure" onToggle={(event) => setActive(event.currentTarget.open)}>
      <summary>Optional · Volumenstrom, Durchmesser oder Rauheit aus Förderhöhe</summary>
      <CalculationTemplate resultsBelowInputs visual={pipeId ? <PipeSectionSketch /> : <CalculationTargetSketch target="head" />} inputs={<>
        <InputSection title="Förderhöhe und Suchbereich" description="Bei Schwerkraftförderung kann die Zielhöhe 0 m sein.">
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
      </>} formulas={<PumpFormulas ids={['energy']} />}
        onReset={() => { setOptions({ minimum: 0 }); setTarget(''); }}
        results={<>
          <PumpValues values={[[pipeId ? property === 'roughness' ? 'Absolute Rauheit k' : 'Rohrinnendurchmesser D' : 'Volumenstrom Q',
            root ? root.value * (pipeId ? 1000 : 3600) : undefined, pipeId ? 'mm' : 'm³/h', true]]} />
          {root && <Button variant="secondary" onClick={() => {
            const { value } = root;
            onChange(pipeId ? { ...project, pipes: project.pipes.map((pipe) => pipe.id === pipeId ? withPipeHydraulicValue(pipe, property, value) : pipe) } : { ...project, flow: value });
          }}>Ergebnis in die Anlage übernehmen</Button>}
        </>}
        status={solution && <CalculationStatus state={root ? 'valid' : complete ? 'invalid' : 'pending'}>
          {root ? 'Eine Lösung im gewählten Suchbereich.' : solution.message}
        </CalculationStatus>}
        trace={root && options.head !== undefined && <CalculationStep title="Bilanzrest" formula="ΔH = H_A − H_Ziel"
          substituted={fmt(root.residual + options.head) + ' m − ' + fmt(options.head) + ' m'}
          result={fmt(root.residual) + ' m'}><p className="field-description">Bisektion mit {root.iterations} Iterationen.</p></CalculationStep>} />
    </details>
  );
}
