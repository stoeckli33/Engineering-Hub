import { useState } from 'react';
import { Button } from '../../components/Button';
import { CalculationStep } from '../../components/CalculationStep';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { InputField, InputSection, SelectField } from '../../components/FormFields';
import { DataTable } from '../../components/ToolContent';
import { exercise16, exercise2 } from './exerciseProjects';
import { createPipe, newId, type HydraulicProject, type ParallelSetup } from './model';
import { balanceThrottle, solveParallel, type ParallelBranch } from './parallel';
import { PipeEditor } from './PipeEditor';
import { BoundaryInputs } from './ProjectInputs';
import { PumpFormulas, PumpValues } from './PumpCalculationParts';
import { QuantityField } from './QuantityField';
import { SystemChart } from './SystemChart';
import { formatNumber as fmt, units } from './units';

function branch(name: string): ParallelBranch {
  return { id: newId(), name, pipes: [createPipe()], outlet: { kind: 'open-tank', pressureReference: 'gauge' } };
}

function initialSetup(): ParallelSetup {
  return { branches: [branch('Zweig A'), branch('Zweig B')], separate: false, driver: 'flow' };
}

export function ParallelPanel({ project, onChange }: { project: HydraulicProject; onChange: (project: HydraulicProject) => void }) {
  const [initial] = useState(initialSetup);
  const setup = project.parallelSetup ?? initial;
  const { branches, separate, driver, head, maximum } = setup;
  function updateSetup(changes: Partial<ParallelSetup>) {
    onChange({ ...project, parallelSetup: { ...setup, ...changes } });
  }
  const [active, setActive] = useState(false);
  const [referenceCase, setReferenceCase] = useState('');
  const [replace, setReplace] = useState(false);
  const models = separate ? branches : branches.map((item) => ({ ...item, outlet: undefined }));
  const outcome = active && project.resistance.mode === 'sections' ? solveParallel(project, models,
    driver === 'flow' ? { flow: project.flow ?? NaN } : { head: head ?? NaN, maximum: maximum ?? NaN }) : undefined;
  const result = outcome?.result;
  const throttle = result ? balanceThrottle(project, models, result.flow) : undefined;
  const complete = driver === 'flow' ? project.flow !== undefined : head !== undefined && maximum !== undefined;

  function update(item: ParallelBranch) {
    updateSetup({ branches: branches.map((entry) => entry.id === item.id ? item : entry) });
  }

  return (
    <details className="pump-disclosure" onToggle={(event) => setActive(event.currentTarget.open)}>
      <summary>Parallele Stränge und Drosselabgleich</summary>
      <CalculationTemplate layout="wide-inputs" inputs={<>
        <p>Die abschnittsweise gerechnete Hauptleitung führt den Gesamtstrom. Die Zweige teilen sich die Förderhöhe am Abzweig. Zweige werden in Förderrichtung bis zum gemeinsamen Sammler oder bis zu eigenen Endpunkten bilanziert. Das Modell setzt Zweige ohne Rückströmung voraus.</p>
        <div className="pump-actions">
          <SelectField label="Referenz für parallele Stränge" value={referenceCase} onChange={(event) => { setReferenceCase(event.currentTarget.value); setReplace(false); }}>
            <option value="">Übung wählen</option><option value="2">2 · Wasserversorgung</option><option value="16">16 · Trinkwasserbehälter</option>
          </SelectField>
          {replace ? <>
            <Button onClick={() => {
              const value = referenceCase === '2' ? exercise2() : exercise16();
              onChange({ ...value.main, parallelSetup: {
                branches: value.branches, separate: referenceCase === '2', driver: referenceCase === '2' ? 'flow' : 'head', head: 0, maximum: 100,
              } });
              setReplace(false);
            }}>Hauptleitung und Zweige ersetzen</Button>
            <Button variant="secondary" onClick={() => setReplace(false)}>Abbrechen</Button>
          </> : <Button variant="secondary" disabled={!referenceCase} onClick={() => setReplace(true)}>Übungsdaten laden</Button>}
        </div>
        {project.resistance.mode !== 'sections' && <p>Stelle das Widerstandsmodell der Hauptleitung auf Rohrabschnitte um.</p>}
        <InputSection title="Randbedingungen der Parallelschaltung">
          <SelectField label="Zweigende" value={separate ? 'separate' : 'shared'} onChange={(event) => updateSetup({ separate: event.currentTarget.value === 'separate' })}>
            <option value="shared">Gemeinsamer Sammler</option><option value="separate">Getrennte Bilanzgrenzen</option>
          </SelectField>
          <SelectField label="Vorgegebene Grösse" value={driver} onChange={(event) => updateSetup({ driver: event.currentTarget.value as typeof driver })}>
            <option value="flow">Gesamtstrom Q aus der Eingabe</option><option value="head">Pumpenförderhöhe H</option>
          </SelectField>
          {driver === 'head' && <>
            <QuantityField label="Pumpenförderhöhe für die Teilstromrechnung" value={head} units={units.length} onValue={(head) => updateSetup({ head })} />
            <QuantityField label="Obere Grenze des Gesamtstroms" value={maximum} units={units.flow} onValue={(maximum) => updateSetup({ maximum })} />
          </>}
        </InputSection>
        {branches.map((item, index) => <details key={item.id} className="pump-disclosure">
          <summary>{item.name}</summary><CalculationTemplate inputs={<>
            <InputField label="Zweigname" value={item.name} onChange={(event) => update({ ...item, name: event.currentTarget.value })} />
            {separate && <BoundaryInputs position="outlet" boundary={item.outlet ?? { kind: 'open-tank', pressureReference: 'gauge' }} atmosphericPressure={project.fluid.atmosphericPressure} solvesPressure={false} onChange={(outlet) => update({ ...item, outlet })} />}
            <PipeEditor pipes={item.pipes} systemResult={result?.branches[index]} onChange={(pipes) => update({ ...item, pipes })} />
            <Button variant="secondary" disabled={branches.length <= 2} onClick={() => updateSetup({ branches: branches.filter(({ id }) => id !== item.id) })}>Zweig entfernen</Button>
          </>} />
        </details>)}
        <div><Button variant="secondary" onClick={() => updateSetup({ branches: [...branches, branch(`Zweig ${branches.length + 1}`)] })}>Zweig hinzufügen</Button></div>
      </>} formulas={<PumpFormulas ids={['curve', 'loss']} />}
        onReset={() => {
          onChange({ ...project, parallelSetup: initialSetup() });
          setReferenceCase(''); setReplace(false);
        }}
        status={active && <CalculationStatus state={result ? 'valid' : complete && outcome ? 'invalid' : 'pending'}>
          {result ? 'Die Teilströme und die Förderhöhe sind berechenbar.' : outcome?.message ?? 'Ergänze die Randbedingungen der Parallelanlage.'}
        </CalculationStatus>}
        results={result && <>
          <PumpValues values={[
            ['Gesamtstrom des Netzes', result.flow * 3600, 'm³/h', true],
            ['Förderhöhe der Parallelanlage', result.head, 'm', true],
            ['Rest der Kontinuitätsgleichung', result.massResidual, 'm³/s'],
          ]} />
          <DataTable caption="Teilstrom und Verlust je Zweig"><thead><tr><th>Zweig</th><th>Q [m³/h]</th><th>Hᵥ [m]</th><th>H [m]</th><th>Re des ersten Rohrs</th></tr></thead><tbody>
            {result.branches.map((value, index) => <tr key={branches[index].id}><th scope="row">{branches[index].name}</th><td>{fmt(value.flow * 3600)}</td><td>{fmt(value.lossHead)}</td><td>{fmt(value.head)}</td><td>{value.pipes[0] ? fmt(value.pipes[0].reynolds) : '–'}</td></tr>)}
          </tbody></DataTable>
          {throttle && <p className="field-description">Gleichverteilung · Drossel im {throttle.branch}, ζ = {fmt(throttle.zeta)} bei {fmt(throttle.flow * 3600)} m³/h pro Zweig. Bezugsquerschnitt ist das erste aktive Rohr des Zweigs.</p>}
        </>}
        trace={result && <CalculationStep title="Kontinuitätsgleichung" formula="ΔQ = ΣQᵢ − Q"
          substituted={[...result.branches.map(({ flow }, index) => ({ text: (index > 0 ? '+ ' : '') + fmt(flow) + ' m³/s' })),
            { text: '− ' + fmt(result.flow) + ' m³/s' }]}
          result={fmt(result.massResidual) + ' m³/s'}><p className="field-description">Bisektion in {result.iterations} Schritten. Die Bilanzhöhe am Abzweig beträgt {fmt(result.junctionHead)} m.</p></CalculationStep>}
        diagrams={result && <SystemChart project={{ ...project, flow: result.flow }} parallel={models} visual="parallel" />} />
    </details>
  );
}
