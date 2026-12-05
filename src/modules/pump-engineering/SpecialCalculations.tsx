import { useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { SelectField } from '../../components/FormFields';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { CalculationStep } from '../../components/CalculationStep';
import { calculateSystem, type SystemResult } from './hydraulics';
import { FittingShape, FlowArrow, PumpSymbol } from './HydraulicSymbols';
import { PressureProfile } from './InstallationVisuals';
import type { HydraulicProject } from './model';
import type { OperatingPoints, PumpPoint } from './pumpCharacteristics';
import { PumpFormulas, PumpValues, useOverrides } from './PumpCalculationParts';
import { QuantityField } from './QuantityField';
import { affinity, finite, headAtPressure, pressureAtHead, waterHammer } from './specialHydraulics';
import { formatNumber as fmt, gravity, units, type Unit } from './units';

interface ProjectContext { project: HydraulicProject; result?: SystemResult }

function useFields() {
  const edits = useOverrides<string>();
  const field = (id: string, label: string, unit: readonly Unit[], initial?: number) => (
    <QuantityField key={id} label={label} value={edits.value(id, initial)} units={unit} onValue={(next) => edits.set(id, next)}
      description={edits.description(id, initial)} />
  );
  const projectFields = (definitions: readonly (readonly [string, string, readonly Unit[], number | undefined])[]) => {
    const missing = definitions.filter(([, , , fallback]) => fallback === undefined);
    const known = definitions.filter(([, , , fallback]) => fallback !== undefined);
    return <>
      {missing.map((entry) => field(...entry))}
      {known.length > 0 && <details className="pump-disclosure"><summary>Ergänzungen · Übernommene Werte</summary>
        <div className="pump-stack">{known.map((entry) => field(...entry))}</div>
      </details>}
    </>;
  };
  return { field, projectFields, value: edits.value, reset: edits.reset };
}

export function PumpConfiguration() {
  const { field, value, reset } = useFields();
  const [parallel, setParallel] = useState(false);
  const left = value(parallel ? 'q1' : 'h1');
  const right = value(parallel ? 'q2' : 'h2');
  const invalid = [left, right].some((number) => number !== undefined && (!finite(number) || number < 0));
  const total = !invalid && finite(left) && finite(right) && finite(left + right) ? left + right : undefined;
  const state = invalid ? 'invalid' : total === undefined ? 'pending' : 'valid';
  return <CalculationTemplate resultsBelowInputs onReset={() => { reset(); setParallel(false); }} visual={
    <svg className="technical-svg pump-goal-sketch" viewBox="0 0 288 122" role="img"
      aria-label={parallel ? 'Zwei Pumpen in Parallelschaltung' : 'Zwei Pumpen in Serie'}>
      {parallel ? <>
        <path d="M17 61h47V32h65m34 0h61v58h-61m-34 0H64V61m160 0h46" />
        <PumpSymbol x={146} y={32} /><PumpSymbol x={146} y={90} />
        <FlowArrow x={91} y={32} /><FlowArrow x={91} y={90} />
        <text x="174" y="23">Q₁</text><text x="174" y="81">Q₂</text>
      </> : <>
        <path d="M17 61h62m34 0h60m34 0h62" />
        <PumpSymbol x={96} y={61} /><PumpSymbol x={190} y={61} />
        <FlowArrow x={124} y={61} /><text x="88" y="33">H₁</text><text x="182" y="33">H₂</text>
      </>}
    </svg>
  } inputs={<>
    <SelectField label="Pumpenschaltung" value={parallel ? 'parallel' : 'series'} onChange={(event) => setParallel(event.currentTarget.value === 'parallel')}>
      <option value="series">Serie bei gleichem Volumenstrom</option><option value="parallel">Parallel bei gleicher Förderhöhe</option>
    </SelectField>
    {parallel ? <>{field('q1', 'Volumenstrom Pumpe 1', units.flow)}{field('q2', 'Volumenstrom Pumpe 2', units.flow)}</>
      : <>{field('h1', 'Förderhöhe Pumpe 1', units.length)}{field('h2', 'Förderhöhe Pumpe 2', units.length)}</>}
  </>} formulas={<PumpFormulas ids={['configuration']} />}
    results={<PumpValues state={state} values={[[parallel ? 'Gesamtvolumenstrom' : 'Gesamtförderhöhe', total === undefined ? undefined : total * (parallel ? 3600 : 1), parallel ? 'm³/h' : 'm', true]]} />}
    status={<CalculationStatus state={state}>{invalid ? 'Volumenstrom und Förderhöhe müssen nichtnegativ sein.' : total === undefined ? 'Ergänze beide Pumpenwerte.' : 'Die beiden Pumpenwerte sind addierbar.'}</CalculationStatus>}
    trace={total !== undefined && <CalculationStep formula={parallel ? 'Q_ges = Q₁ + Q₂' : 'H_ges = H₁ + H₂'}
      substituted={fmt(left!) + ' ' + (parallel ? 'm³/s' : 'm') + ' + ' + fmt(right!) + ' ' + (parallel ? 'm³/s' : 'm')}
      result={fmt(total * (parallel ? 3600 : 1)) + ' ' + (parallel ? 'm³/h' : 'm')} />} />;
}

export function AffinityPanel({ project, result, speeds, onSpeeds, referencePoint, onAddCurve, renderChart, adjusted }: ProjectContext & {
  speeds: { reference?: number; adjusted?: number };
  onSpeeds: (speeds: { reference?: number; adjusted?: number }) => void;
  referencePoint?: PumpPoint;
  onAddCurve?: () => void;
  renderChart: (reference: Partial<PumpPoint>, scaledFlow?: number) => ReactNode;
  adjusted?: OperatingPoints;
}) {
  const { projectFields, value, reset } = useFields();
  const startingFlow = referencePoint?.flow ?? project.flow;
  const startingHead = referencePoint?.head ?? result?.head;
  const reference = { flow: value('q', startingFlow), head: value('h', startingHead) };
  const power = value('p', referencePoint?.shaft);
  const estimate = affinity(speeds.reference, speeds.adjusted, reference.flow, reference.head, power);
  const invalid = [speeds.reference, speeds.adjusted].some((n) => n !== undefined && (!finite(n) || n <= 0))
    || [reference.flow, reference.head, power].some((number) => number !== undefined && (!finite(number) || number < 0));
  const state = invalid ? 'invalid' : estimate ? 'valid' : 'pending';
  const ratio = finite(speeds.reference) && finite(speeds.adjusted) && speeds.reference > 0 ? speeds.adjusted / speeds.reference : undefined;
  return <CalculationTemplate onReset={() => { reset(); onSpeeds({}); }} resultsBelowInputs inputs={<>
    <QuantityField label="Ausgangsdrehzahl n₁" units={units.speed} value={speeds.reference} onValue={(reference) => onSpeeds({ ...speeds, reference })} />
    <QuantityField label="Neue Drehzahl n₂" units={units.speed} value={speeds.adjusted} onValue={(adjusted) => onSpeeds({ ...speeds, adjusted })} />
    {projectFields([
      ['q', 'Volumenstrom Q₁', units.flow, startingFlow],
      ['h', 'Förderhöhe H₁', units.length, startingHead],
      ['p', 'Wellenleistung P₁ (optional)', units.power, referencePoint?.shaft],
    ])}
    {onAddCurve && <div><Button variant="secondary" onClick={onAddCurve}>Pumpenkennlinie eingeben</Button></div>}
  </>} formulas={<PumpFormulas ids={['affinity']} />}
    results={<div className="pump-stack">
      <PumpValues state={state} values={[
        ['Volumenstrom Q₂ am ähnlichen Punkt', estimate && estimate.flow * 3600, 'm³/h', true],
        ['Förderhöhe H₂ am ähnlichen Punkt', estimate?.head, 'm', true],
        ['Wellenleistung P₂ am ähnlichen Punkt', estimate?.power === undefined ? undefined : estimate.power / 1000, 'kW'],
      ]} />
      {adjusted?.points?.map(({ flow, head }, index) => <PumpValues key={flow} state={adjusted.points!.length === 1 && !adjusted.overlap ? 'valid' : 'pending'}
        values={[[('Volumenstrom · Schnittpunkt ' + (index + 1)), flow * 3600, 'm³/h', true], [('Förderhöhe · Schnittpunkt ' + (index + 1)), head, 'm', true]]} />)}
      {adjusted?.message && <p className="field-description">{adjusted.message}</p>}
    </div>}
    status={<CalculationStatus state={state}>{invalid ? 'Drehzahlen müssen positiv sein. Prüfe auch Volumenstrom, Förderhöhe und Leistung.' : estimate ? 'Die Ähnlichkeitsumrechnung ist für den gegebenen Punkt möglich.' : 'Ergänze beide Drehzahlen und den Ausgangspunkt.'}</CalculationStatus>}
    trace={estimate && finite(ratio) && <div className="pump-stack">
      <CalculationStep formula="Q₂ = Q₁·r" substituted={fmt(reference.flow!) + ' m³/s · ' + fmt(ratio)} result={fmt(estimate.flow * 3600) + ' m³/h'} />
      <CalculationStep formula="H₂ = H₁·r²" substituted={fmt(reference.head!) + ' m · (' + fmt(ratio) + ')²'} result={fmt(estimate.head) + ' m'} />
      {estimate.power !== undefined && <CalculationStep formula="P₂ = P₁·r³"
        substituted={fmt(power! / 1000) + ' kW · (' + fmt(ratio) + ')³'} result={fmt(estimate.power / 1000) + ' kW'} />}
    </div>}
    diagrams={renderChart(reference, estimate?.flow)} />;
}

export function PressurePanel({ project, result }: ProjectContext) {
  const [inverse, setInverse] = useState(false);
  const { projectFields, value, reset } = useFields();
  const rho = value('rho', project.fluid.density);
  const datum = result?.inlet;
  const v = value('v', datum?.velocity);
  const z = value('z', datum?.elevation);
  const atmosphere = value('atmosphere', project.fluid.atmosphericPressure);
  const p = value('p', datum?.absolutePressure);
  const head = inverse ? value('h', datum?.totalHead) : headAtPressure(p, rho, v, z);
  const pressure = pressureAtHead(head, rho, v, z, atmosphere);
  const invalid = (rho !== undefined && (!finite(rho) || rho <= 0)) || (v !== undefined && (!finite(v) || v < 0))
    || (atmosphere !== undefined && (!finite(atmosphere) || atmosphere <= 0)) || (!inverse && finite(p) && p < 0)
    || (pressure?.absolute ?? 0) < 0;
  const state = invalid ? 'invalid' : pressure ? 'valid' : 'pending';
  return <CalculationTemplate onReset={() => { reset(); setInverse(false); }} resultsBelowInputs visual={
    <svg className="technical-svg pump-goal-sketch" viewBox="0 0 270 82" role="img" aria-label="Messstelle mit Druck, Geschwindigkeit und Bezugshöhe">
      <path d="M28 39h214M28 52h214m-154-13V21h30" /><circle cx="126" cy="21" r="8" />
      <path className="tech-unknown" d="M28 74h214" /><path d="M197 52v22m-3-18 3-4 3 4m-6 14 3 4 3-4" />
      <FlowArrow x={40} y={46} /><text x="142" y="24">p</text><text x="72" y="46">v</text><text x="207" y="67">z</text>
    </svg>
  } inputs={<>
    <SelectField label="Gesuchte Druckgrösse" value={inverse ? 'pressure' : 'head'} onChange={(event) => setInverse(event.currentTarget.value === 'pressure')}>
      <option value="head">Totalenergiehöhe aus Absolutdruck</option><option value="pressure">Statischer Druck aus Totalenergiehöhe</option>
    </SelectField>
    {projectFields([
      ['rho', 'Dichte ρ', units.density, project.fluid.density],
      ['v', 'Geschwindigkeit v', units.velocity, datum?.velocity],
      ['z', 'Punkthöhe z', units.length, datum?.elevation],
      ['atmosphere', 'Atmosphärendruck', units.pressure, project.fluid.atmosphericPressure],
      inverse ? ['h', 'Absolute Totalenergiehöhe hₜₒₜ', units.length, datum?.totalHead]
        : ['p', 'Statischer Druck absolut', units.pressure, datum?.absolutePressure],
    ])}
  </>} formulas={<PumpFormulas ids={['pressure', 'loss']} />}
    results={<PumpValues state={state} values={[
      ['Totalenergiehöhe', head, 'm', !inverse], ['Statischer Druck absolut', pressure && pressure.absolute / 1000, 'kPa', inverse],
      ['Statischer Relativdruck', pressure && pressure.relative / 1000, 'kPa'], ['Geschwindigkeitsdruck', pressure && pressure.dynamic / 1000, 'kPa'],
    ]} />}
    status={<CalculationStatus state={state}>{invalid ? 'Prüfe Druckbezug, Höhe, Dichte und Geschwindigkeit. Absolutdruck darf nicht negativ sein.' : pressure ? 'Die Werte sind für diesen Bezugspunkt berechenbar.' : 'Ergänze die Angaben für den Bezugspunkt.'}</CalculationStatus>}
    trace={pressure && head !== undefined && finite(rho) && finite(v) && finite(z) && <CalculationStep
      formula={inverse ? 'p_abs = ρ·g·(h_tot − z) − ρ·v²/2' : 'h_tot = p_abs/(ρ·g) + v²/(2·g) + z'}
      substituted={inverse ? fmt(rho) + ' kg/m³ · ' + gravity + ' m/s² · (' + fmt(head) + ' m − ' + fmt(z) + ' m) − ' + fmt(pressure.dynamic) + ' Pa'
        : fmt(p!) + ' Pa/(' + fmt(rho) + ' kg/m³ · ' + gravity + ' m/s²) + (' + fmt(v) + ' m/s)²/(2·' + gravity + ' m/s²) + ' + fmt(z) + ' m'}
      result={inverse ? fmt(pressure.absolute / 1000) + ' kPa' : fmt(head) + ' m'} state={state} />}
    diagrams={<PressureProfile project={project} result={result} />} />;
}

export function ViscosityPanel({ project }: ProjectContext) {
  const { field, value, reset } = useFields();
  const viscosity = value('nu');
  const baseline = { ...project, target: 'head' as const };
  const current = calculateSystem(baseline).result;
  const auto = project.resistance.mode === 'sections' && project.pipes.some((item) => item.enabled && item.frictionMode === 'auto');
  const comparison = finite(viscosity) && viscosity > 0 && auto
    ? calculateSystem({ ...baseline, fluid: { ...project.fluid, viscosity, viscosityKind: 'kinematic' } }).result : undefined;
  const state = viscosity !== undefined && (!finite(viscosity) || viscosity <= 0) ? 'invalid' : comparison ? 'valid' : 'pending';
  return <CalculationTemplate onReset={reset} resultsBelowInputs visual={
    <svg className="technical-svg pump-goal-sketch" viewBox="0 0 270 78" role="img" aria-label="Viskosität und Reibung in einer Rohrleitung">
      <path d="M21 17h225M21 61h225M66 17Q198 39 66 61" />
      <FlowArrow x={66} y={28} /><FlowArrow x={86} y={39} /><FlowArrow x={66} y={50} />
      <text x="172" y="44">ν · λ · Hᵥ</text>
    </svg>
  } inputs={field('nu', 'Vergleichswert kinematische Viskosität ν', units.kinematicViscosity)}
      formulas={<PumpFormulas ids={['viscosity', 'friction']} />}
      results={<PumpValues state={state} values={[
        ['Gesamtverluste bei aktuellem Medium', current?.lossHead, 'm'],
        ['Gesamtverluste bei Vergleichsmedium', comparison?.lossHead, 'm', true],
      ]} />}
      status={<CalculationStatus state={state}>{state === 'invalid' ? 'Die Viskosität muss positiv sein.' : comparison ? 'Die Anlagenverluste wurden erneut berechnet.'
        : auto ? 'Ergänze die Vergleichsviskosität und prüfe die Eingaben der Anlage.' : 'Der Vergleich benötigt einen aktiven Abschnitt mit automatischer Rohrreibung.'}</CalculationStatus>} />
}

export function SurgePanel({ project }: ProjectContext) {
  const { field, projectFields, value, reset } = useFields();
  const density = value('rho', project.fluid.density);
  const wave = value('wave');
  const drop = value('delta');
  const activePipes = project.resistance.mode === 'sections' ? project.pipes.filter(({ enabled }) => enabled) : [];
  const referenceLength = activePipes.length === 1 ? activePipes[0].length : undefined;
  const length = value('length', referenceLength);
  const duration = value('time');
  const data = waterHammer(density, wave, drop, length, duration);
  const invalid = [density, wave, length].some((number) => number !== undefined && (!finite(number) || number <= 0))
    || (drop !== undefined && !finite(drop)) || (duration !== undefined && (!finite(duration) || duration < 0));
  const state = invalid || data?.rapid === false ? 'invalid' : data?.rapid ? 'valid' : 'pending';
  return <CalculationTemplate onReset={reset} resultsBelowInputs visual={
    <svg className="technical-svg pump-goal-sketch" viewBox="0 0 270 85" role="img" aria-label="Druckwelle vom schliessenden Ventil in die Rohrleitung">
      <path d="M30 49h154m42 0h15M35 58v20m166-20v20m-166-6h64m22 0h80" />
      <g transform="translate(183 35) scale(1.75)"><FittingShape kind="gate" /></g>
      <FlowArrow x={65} y={49} />
      <path className="tech-flow" d="M181 23H93m6-4-6 4 6 4" />
      <text x="113" y="16">Δp</text><text x="105" y="76">L</text>
    </svg>
  } inputs={<>
    {field('wave', 'Druckwellengeschwindigkeit a', units.velocity)}
    {field('delta', 'Geschwindigkeitsabnahme Δv', units.velocity)}
    {field('time', 'Schliesszeit (optional)', [{ label: 's', factor: 1 }, { label: 'ms', factor: 0.001 }])}
    {projectFields([
      ['length', 'Länge der betroffenen Leitung L', units.length, referenceLength],
      ['rho', 'Dichte ρ', units.density, project.fluid.density],
    ])}
  </>} formulas={<PumpFormulas ids={['surge']} />} results={<PumpValues state={state} values={[
    ['Joukowsky-Druckänderung', data && data.change / 100000, 'bar', true], ['Reflexionszeit', data?.reflectionTime, 's'],
  ]} />} status={<CalculationStatus state={state}>{invalid ? 'Prüfe Dichte, Wellengeschwindigkeit, Leitungslänge und Schliesszeit.'
    : data?.rapid === false ? 'Die Schliesszeit ist länger als die Reflexionszeit. Der Joukowsky-Wert beschreibt hierfür keinen Spitzendruck.'
      : data?.rapid ? 'Die eingegebene Schliesszeit erfüllt die angenommene Bedingung für einen schnellen Vorgang.'
        : data ? 'Für die Einordnung als schneller Vorgang fehlt die Schliesszeit.' : 'Ergänze die Daten der betroffenen Leitung.'}</CalculationStatus>}
    trace={data && <CalculationStep formula="Δp = ρ·a·Δv" substituted={fmt(density!) + ' kg/m³ · ' + fmt(wave!) + ' m/s · ' + fmt(drop!) + ' m/s'}
      result={fmt(data.change / 100000) + ' bar'} state={state} />} />;
}
