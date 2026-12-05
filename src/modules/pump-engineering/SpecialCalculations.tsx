import { useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { SelectField } from '../../components/FormFields';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { CalculationStep } from '../../components/CalculationStep';
import { calculateSystem, type SystemResult } from './hydraulics';
import { PressureProfile } from './InstallationVisuals';
import type { HydraulicProject } from './model';
import type { OperatingPoints, PumpPoint } from './pumpCharacteristics';
import { PumpFormulas, PumpValues, useOverrides } from './PumpCalculationParts';
import { QuantityField } from './QuantityField';
import { affinity, finite, headAtPressure, mixture, pressureAtHead, waterHammer } from './specialHydraulics';
import { formatNumber as fmt, gravity, units, type Unit } from './units';

interface ProjectContext { project: HydraulicProject; result?: SystemResult }

function useFields() {
  const edits = useOverrides<string>();
  const field = (id: string, label: string, unit: readonly Unit[], initial?: number) => (
    <QuantityField key={id} label={label} value={edits.value(id, initial)} units={unit} onValue={(next) => edits.set(id, next)}
      description={edits.description(id, initial)} />
  );
  return { field, value: edits.value, reset: edits.reset };
}

export function PumpConfiguration() {
  const { field, value, reset } = useFields();
  const [parallel, setParallel] = useState(false);
  const left = value(parallel ? 'q1' : 'h1');
  const right = value(parallel ? 'q2' : 'h2');
  const invalid = [left, right].some((number) => number !== undefined && (!finite(number) || number < 0));
  const total = !invalid && finite(left) && finite(right) && finite(left + right) ? left + right : undefined;
  const state = invalid ? 'invalid' : total === undefined ? 'pending' : 'valid';
  return <CalculationTemplate onReset={() => { reset(); setParallel(false); }} inputs={<>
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
  const { field, value, reset } = useFields();
  const reference = { flow: value('q', referencePoint?.flow ?? project.flow), head: value('h', referencePoint?.head ?? result?.head) };
  const power = value('p', referencePoint?.shaft);
  const estimate = affinity(speeds.reference, speeds.adjusted, reference.flow, reference.head, power);
  const invalid = [speeds.reference, speeds.adjusted].some((n) => n !== undefined && (!finite(n) || n <= 0))
    || [reference.flow, reference.head, power].some((number) => number !== undefined && (!finite(number) || number < 0));
  const state = invalid ? 'invalid' : estimate ? 'valid' : 'pending';
  const ratio = finite(speeds.reference) && finite(speeds.adjusted) && speeds.reference > 0 ? speeds.adjusted / speeds.reference : undefined;
  return <CalculationTemplate onReset={() => { reset(); onSpeeds({}); }} inputs={<>
    <QuantityField label="Ausgangsdrehzahl n₁" units={units.speed} value={speeds.reference} onValue={(reference) => onSpeeds({ ...speeds, reference })} />
    <QuantityField label="Neue Drehzahl n₂" units={units.speed} value={speeds.adjusted} onValue={(adjusted) => onSpeeds({ ...speeds, adjusted })} />
    {field('q', 'Volumenstrom Q₁', units.flow, referencePoint?.flow ?? project.flow)}
    {field('h', 'Förderhöhe H₁', units.length, referencePoint?.head ?? result?.head)}
    {field('p', 'Wellenleistung P₁ (optional)', units.power, referencePoint?.shaft)}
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
  const { field, value, reset } = useFields();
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
  return <CalculationTemplate onReset={() => { reset(); setInverse(false); }} inputs={<>
    <SelectField label="Gesuchte Druckgrösse" value={inverse ? 'pressure' : 'head'} onChange={(event) => setInverse(event.currentTarget.value === 'pressure')}>
      <option value="head">Totalenergiehöhe aus Absolutdruck</option><option value="pressure">Statischer Druck aus Totalenergiehöhe</option>
    </SelectField>
    {field('rho', 'Dichte ρ', units.density, project.fluid.density)}
    {field('v', 'Geschwindigkeit v', units.velocity, datum?.velocity)}
    {field('z', 'Punkthöhe z', units.length, datum?.elevation)}
    {field('atmosphere', 'Atmosphärendruck', units.pressure, project.fluid.atmosphericPressure)}
    {inverse ? field('h', 'Absolute Totalenergiehöhe hₜₒₜ', units.length, datum?.totalHead) : field('p', 'Statischer Druck absolut', units.pressure, datum?.absolutePressure)}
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
  const solids = useFields();
  const viscosity = value('nu');
  const baseline = { ...project, target: 'head' as const };
  const current = calculateSystem(baseline).result;
  const auto = project.resistance.mode === 'sections' && project.pipes.some((item) => item.enabled && item.frictionMode === 'auto');
  const comparison = finite(viscosity) && viscosity > 0 && auto
    ? calculateSystem({ ...baseline, fluid: { ...project.fluid, viscosity, viscosityKind: 'kinematic' } }).result : undefined;
  const liquid = solids.value('liquid', project.fluid.density);
  const solid = solids.value('solid', project.fluid.solidsDensity);
  const fraction = solids.value('fraction', project.fluid.solidsFraction);
  const combined = mixture(liquid, solid, fraction);
  const mixtureState = [liquid, solid, fraction].some((number) => number === undefined) ? 'pending' : combined ? 'valid' : 'invalid';
  const state = viscosity !== undefined && (!finite(viscosity) || viscosity <= 0) ? 'invalid' : comparison ? 'valid' : 'pending';
  return <div className="pump-stack">
    <CalculationTemplate onReset={reset} inputs={field('nu', 'Vergleichswert kinematische Viskosität ν', units.kinematicViscosity)}
      formulas={<PumpFormulas ids={['flow', 'friction']} />}
      results={<PumpValues state={state} values={[
        ['Gesamtverluste bei aktuellem Medium', current?.lossHead, 'm'],
        ['Gesamtverluste bei Vergleichsmedium', comparison?.lossHead, 'm', true],
      ]} />}
      status={<CalculationStatus state={state}>{state === 'invalid' ? 'Die Viskosität muss positiv sein.' : comparison ? 'Die Anlagenverluste wurden erneut berechnet.'
        : auto ? 'Ergänze die Vergleichsviskosität und prüfe die Eingaben der Anlage.' : 'Der Vergleich benötigt einen aktiven Abschnitt mit automatischer Rohrreibung.'}</CalculationStatus>} />
    <details className="pump-disclosure"><summary>Feststoffe und Mischungsdichte</summary>
      <CalculationTemplate onReset={solids.reset} inputs={<>
        {solids.field('liquid', 'Flüssigkeitsdichte ρ_F', units.density, project.fluid.density)}
        {solids.field('solid', 'Feststoffdichte ρ_S', units.density, project.fluid.solidsDensity)}
        {solids.field('fraction', 'Feststoffanteil am Volumen φ', units.percent, project.fluid.solidsFraction)}
      </>} formulas={<PumpFormulas ids={['viscosity']} />} results={<PumpValues state={mixtureState} values={[
        ['Mischungsdichte', combined?.density, 'kg/m³', true], ['Massenanteil Feststoff', combined && combined.massFraction * 100, '%'],
      ]} />}
        status={<CalculationStatus state={mixtureState}>{mixtureState === 'valid' ? 'Die Mischungsdichte wurde bei additiven Volumen berechnet.'
          : mixtureState === 'invalid' ? 'Prüfe die Dichten und den Volumenanteil.' : 'Ergänze beide Dichten und den Volumenanteil.'}</CalculationStatus>}
        trace={combined && <CalculationStep formula="ρ_mix = (1 − φ)·ρ_F + φ·ρ_S"
          substituted={'(1 − ' + fmt(fraction!) + ')·' + fmt(liquid!) + ' kg/m³ + ' + fmt(fraction!) + '·' + fmt(solid!) + ' kg/m³'}
          result={fmt(combined.density) + ' kg/m³'} />} />
    </details>
  </div>;
}

export function SurgePanel({ project }: ProjectContext) {
  const { field, value, reset } = useFields();
  const density = value('rho', project.fluid.density);
  const wave = value('wave');
  const drop = value('delta');
  const length = value('length');
  const duration = value('time');
  const data = waterHammer(density, wave, drop, length, duration);
  const invalid = [density, wave, length].some((number) => number !== undefined && (!finite(number) || number <= 0))
    || (drop !== undefined && !finite(drop)) || (duration !== undefined && (!finite(duration) || duration < 0));
  const state = invalid || data?.rapid === false ? 'invalid' : data?.rapid ? 'valid' : 'pending';
  return <CalculationTemplate onReset={reset} inputs={<>
    {field('rho', 'Dichte ρ', units.density, project.fluid.density)}
    {field('wave', 'Druckwellengeschwindigkeit a', units.velocity)}
    {field('delta', 'Geschwindigkeitsabnahme Δv', units.velocity)}
    {field('length', 'Länge der betroffenen Leitung L', units.length)}
    {field('time', 'Schliesszeit (optional)', [{ label: 's', factor: 1 }, { label: 'ms', factor: 0.001 }])}
  </>} formulas={<PumpFormulas ids={['surge']} />} results={<PumpValues state={state} values={[
    ['Joukowsky-Druckänderung', data && data.change / 100000, 'bar', true], ['Reflexionszeit', data?.reflectionTime, 's'],
  ]} />} status={<CalculationStatus state={state}>{invalid ? 'Prüfe Dichte, Wellengeschwindigkeit, Leitungslänge und Schliesszeit.'
    : data?.rapid === false ? 'Die Schliesszeit ist länger als die Reflexionszeit. Der Joukowsky-Wert beschreibt hierfür keinen Spitzendruck.'
      : data?.rapid ? 'Die eingegebene Schliesszeit erfüllt die angenommene Bedingung für einen schnellen Vorgang.'
        : data ? 'Für die Einordnung als schneller Vorgang fehlt die Schliesszeit.' : 'Ergänze die Daten der betroffenen Leitung.'}</CalculationStatus>}
    trace={data && <CalculationStep formula="Δp = ρ·a·Δv" substituted={fmt(density!) + ' kg/m³ · ' + fmt(wave!) + ' m/s · ' + fmt(drop!) + ' m/s'}
      result={fmt(data.change / 100000) + ' bar'} state={state} />} />;
}
