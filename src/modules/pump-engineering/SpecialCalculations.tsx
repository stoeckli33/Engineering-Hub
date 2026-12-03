import { useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { InputSection, SelectField } from '../../components/FormFields';
import { DataTable, ResultCard, WarningBox } from '../../components/ToolContent';
import { calculateSystem, type SystemResult } from './hydraulics';
import type { HydraulicProject } from './model';
import type { OperatingPoints, PumpPoint } from './pumpCharacteristics';
import { QuantityField } from './QuantityField';
import { affinity, eulerHead, finite, headAtPressure, mixture, npsh, pressureAtHead, pumpPower, velocityTriangle, waterHammer } from './specialHydraulics';
import { TraceMath } from './TraceMath';
import { formatNumber as fmt, gravity, units, type Unit } from './units';

type Value = number | undefined;
const time = [{ label: 'h', factor: 3600 }, { label: 's', factor: 1 }, { label: 'min', factor: 60 }];

function useFields() {
  const [values, setValues] = useState<Record<string, Value>>({});
  const value = (id: string, initial?: number) => id in values ? values[id] : initial;
  const field = (id: string, label: string, unit: readonly Unit[], initial?: number) => (
    <QuantityField key={id} label={label} value={value(id, initial)} units={unit} onValue={(next) => setValues((previous) => ({ ...previous, [id]: next }))} />
  );
  return { value, field };
}

function Numbers({ values }: { values: readonly [string, Value, string][] }) {
  return (
    <div className="pump-fields">
      {values.map(([label, value, unit]) => <ResultCard key={label} label={label} value={value === undefined ? '–' : fmt(value)} unit={value === undefined ? undefined : unit} />)}
    </div>
  );
}

interface ProjectContext { project: HydraulicProject; result?: SystemResult }

interface OperatingPointProps {
  rows: readonly Partial<PumpPoint>[];
  count: number;
  onCount: (count: number) => void;
  onPoint: (index: number, point: Partial<PumpPoint>) => void;
  operating: OperatingPoints;
  adjusted?: OperatingPoints;
}

export function OperatingPoint({ rows, count, onCount, onPoint, operating, adjusted }: OperatingPointProps) {
  return (
    <div className="pump-stack">
      <SelectField label="Anzahl Kennlinienpunkte" value={count} onChange={(event) => onCount(Number(event.currentTarget.value))}
        description="Verwende drei bis sechs Punkte bei derselben Drehzahl. Die quadratische Näherung gilt im eingegebenen Volumenstrombereich.">
        {[3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}
      </SelectField>
      {rows.slice(0, count).map((point, index) => (
        <InputSection key={index} title={`Kennlinienpunkt ${index + 1}`}>
          <QuantityField label={`Volumenstrom Q, Punkt ${index + 1}`} value={point.flow} units={[units.flow[0]]} onValue={(flow) => onPoint(index, { ...point, flow })} />
          <QuantityField label={`Förderhöhe H, Punkt ${index + 1}`} value={point.head} units={[units.length[0]]} onValue={(head) => onPoint(index, { ...point, head })} />
        </InputSection>
      ))}
      {([{ title: 'Betriebspunkte bei Ausgangsdrehzahl', ...operating }, ...(adjusted ? [{ title: 'Betriebspunkte bei neuer Drehzahl', ...adjusted }] : [])]).map(({ title, points, message }) => (
        points ? <DataTable key={title} caption={title}><thead><tr><th scope="col">Q [m³/h]</th><th scope="col">H [m]</th></tr></thead><tbody>
          {points.map(({ flow, head }) => <tr key={flow}><td>{fmt(flow * 3600)}</td><td>{fmt(head)}</td></tr>)}
        </tbody></DataTable> : <p key={title} className="field-description">{title} · {message}</p>
      ))}
    </div>
  );
}

export function PumpConfiguration() {
  const { field, value } = useFields();
  const [parallel, setParallel] = useState(false);
  const left = value(parallel ? 'q1' : 'h1');
  const right = value(parallel ? 'q2' : 'h2');
  const total = finite(left) && finite(right) && left >= 0 && right >= 0 && finite(left + right) ? left + right : undefined;
  return (
    <div className="pump-stack">
      <SelectField label="Pumpenschaltung" value={parallel ? 'parallel' : 'series'} onChange={(event) => setParallel(event.currentTarget.value === 'parallel')}>
        <option value="series">Serie bei gleichem Volumenstrom</option><option value="parallel">Parallel bei gleicher Förderhöhe</option>
      </SelectField>
      <div className="pump-fields pump-form-row">
        {parallel ? <>{field('q1', 'Volumenstrom Pumpe 1', units.flow)}{field('q2', 'Volumenstrom Pumpe 2', units.flow)}</>
          : <>{field('h1', 'Förderhöhe Pumpe 1', units.length)}{field('h2', 'Förderhöhe Pumpe 2', units.length)}</>}
      </div>
      <Numbers values={[[parallel ? 'Gesamtvolumenstrom' : 'Gesamtförderhöhe', parallel && total !== undefined ? total * 3600 : total, parallel ? 'm³/h' : 'm']]} />
    </div>
  );
}

export function AffinityPanel({ project, result, speeds, onSpeeds, referencePoint, onAddCurve, renderChart, adjusted }: ProjectContext & {
  speeds: { reference?: number; adjusted?: number };
  onSpeeds: (speeds: { reference?: number; adjusted?: number }) => void;
  referencePoint?: PumpPoint;
  onAddCurve?: () => void;
  renderChart: (reference: Partial<PumpPoint>, scaledFlow?: number) => ReactNode;
  adjusted?: OperatingPoints;
}) {
  const { field, value } = useFields();
  const reference = { flow: value('q', referencePoint?.flow ?? project.flow), head: value('h', referencePoint?.head ?? result?.head) };
  const estimate = affinity(speeds.reference, speeds.adjusted, reference.flow, reference.head, value('p'));
  return (
    <div className="pump-stack">
      <div className="pump-fields pump-form-row">
        <QuantityField label="Ausgangsdrehzahl n₁" units={units.speed} value={speeds.reference} onValue={(reference) => onSpeeds({ ...speeds, reference })} />
        <QuantityField label="Neue Drehzahl n₂" units={units.speed} value={speeds.adjusted} onValue={(adjusted) => onSpeeds({ ...speeds, adjusted })} />
        {field('q', 'Volumenstrom Q₁', units.flow, referencePoint?.flow ?? project.flow)}{field('h', 'Förderhöhe H₁', units.length, referencePoint?.head ?? result?.head)}{field('p', 'Leistung P₁ (optional)', units.power)}</div>
      {onAddCurve && <div className="pump-actions"><Button variant="secondary" onClick={onAddCurve}>Pumpenkennlinie eingeben</Button></div>}
      <p className="field-description">Die Ähnlichkeitsparabel verbindet entsprechende Punkte bei verschiedenen Drehzahlen. Der neue Betriebspunkt liegt dort, wo die umgerechnete Pumpenkennlinie die Anlagenkennlinie schneidet.</p>
      {renderChart(reference, estimate?.flow)}
      <Numbers values={[[ 'Volumenstrom Q₂ am ähnlichen Punkt', estimate && estimate.flow * 3600, 'm³/h'], ['Förderhöhe H₂ am ähnlichen Punkt', estimate?.head, 'm'], ['Leistung P₂ am ähnlichen Punkt', estimate?.power === undefined ? undefined : estimate.power / 1000, 'kW']]} />
      {adjusted?.points?.map(({ flow, head }, index) => <Numbers key={flow} values={[[`Volumenstrom am neuen Betriebspunkt ${index + 1}`, flow * 3600, 'm³/h'], [`Förderhöhe am neuen Betriebspunkt ${index + 1}`, head, 'm']]} />)}
      {adjusted?.message && <p className="field-description">{adjusted.message}</p>}
    </div>
  );
}

export function EnergyPanel({ project, result }: ProjectContext) {
  const { field, value } = useFields();
  const hydraulic = pumpPower(project.fluid.density, project.flow, result?.head);
  const power = pumpPower(project.fluid.density, project.flow, result?.head, value('eta'), value('drive'), value('duration'));
  const figures: [string, Value, string][] = [['Hydraulische Leistung', hydraulic && hydraulic.hydraulic / 1000, 'kW']];
  if (power?.shaft !== undefined) figures.push(['Wellenleistung', power.shaft / 1000, 'kW']);
  if (power?.electrical !== undefined) figures.push(['Elektrische Leistung', power.electrical / 1000, 'kW']);
  if (power?.energy !== undefined) figures.push(['Elektrische Energie', power.energy / 3600000, 'kWh']);
  return (
    <div className="pump-stack">
      <Numbers values={figures} />
      <div className="pump-live-calculation">
        <TraceMath value="P_hyd = ρ · g · Q · Hₐ" />
        {hydraulic && result && project.fluid.density !== undefined && <TraceMath value={`= ${fmt(project.fluid.density)} kg/m³ · ${gravity} m/s² · ${fmt(result.flow)} m³/s · ${fmt(result.head)} m = ${fmt(hydraulic.hydraulic / 1000)} kW`} />}
      </div>
      <details className="pump-disclosure"><summary>Wirkungsgrade und Betriebsdauer</summary>
        <div className="pump-stack">
          <p className="field-description">Die Wirkungsgrade bestimmen Wellenleistung und elektrische Leistung. Mit der Betriebsdauer lässt sich zusätzlich der Stromverbrauch in kWh berechnen.</p>
          <div className="pump-fields pump-form-row">{field('eta', 'Pumpenwirkungsgrad ηₚ', units.percent)}{field('drive', 'Antriebswirkungsgrad ηₐ', units.percent)}{field('duration', 'Betriebsdauer t', time)}</div>
          {result && !power && <WarningBox>Für den Pumpenbetrieb muss die Förderhöhe nichtnegativ sein. Wirkungsgrade müssen grösser als null und höchstens 100 % sein. Die Betriebsdauer muss mindestens 0 betragen.</WarningBox>}
        </div>
      </details>
    </div>
  );
}

export function NpshPanel({ project, result }: ProjectContext) {
  const [source, setSource] = useState('flange');
  const { field, value } = useFields();
  const fromInlet = source === 'inlet';
  const suctionPipes = project.pipes.filter((item) => item.enabled && item.side === 'suction');
  const outletLosses = result?.pipes.filter(({ id }) => project.pipes.some((item) => item.id === id && item.side === 'discharge'));
  const suction = result && project.resistance.mode === 'sections' ? project.resistance.suctionPercent === undefined
    ? suctionPipes.length ? result.pipes.filter(({ id }) => suctionPipes.some((item) => item.id === id)).reduce((sum, item) => sum + item.lossHead, 0) : undefined
    : outletLosses?.length ? outletLosses.reduce((sum, item) => sum + item.lossHead, 0) * project.resistance.suctionPercent / 100 : undefined : undefined;
  const inlet = project.layout === 'closed-loop' ? project.loopBoundary : project.inlet;
  const elevation = finite(inlet?.elevation) && finite(project.pumpElevation) ? inlet.elevation - project.pumpElevation : undefined;
  const key = fromInlet ? 'entry' : 'flange';
  const pressure = fromInlet ? result?.inlet?.absolutePressure : undefined;
  const speed = fromInlet ? result?.inlet?.velocity : undefined;
  const data = npsh(value('rho', project.fluid.density), value(`${key}Pressure`, pressure), value('vapour', project.fluid.vaporPressure),
    value(`${key}Speed`, speed), fromInlet ? value('z', elevation) : 0, fromInlet ? value('loss', suction) : 0, value('required'));
  const npsh3 = value('npsh3');
  const margin3 = data && finite(npsh3) && npsh3 >= 0 ? data.available - npsh3 : undefined;
  return (
    <div className="pump-stack">
      <SelectField label="NPSH-Berechnungsbezug" value={source} onChange={(event) => setSource(event.currentTarget.value)}><option value="flange">Direkt am Saugflansch</option><option value="inlet">Vom Eintritt bis zum Saugflansch</option></SelectField>
      <div className="pump-fields pump-form-row">{field('rho', 'Dichte ρ', units.density, project.fluid.density)}{field('vapour', 'Dampfdruck pᵥ absolut', units.pressure, project.fluid.vaporPressure)}
        {field(`${key}Pressure`, fromInlet ? 'Eintrittsdruck pₑ absolut' : 'Saugdruck pₛ absolut', units.pressure, pressure)}
        {field(`${key}Speed`, fromInlet ? 'Eintrittsgeschwindigkeit vₑ' : 'Geschwindigkeit am Saugflansch vₛ', units.velocity, speed)}
        {fromInlet && <>{field('z', 'Höhendifferenz zₑ − zₛ', units.length, elevation)}{field('loss', 'Verluste bis zum Saugflansch', units.length, suction)}</>}
        {field('required', 'NPSH erforderlich laut Kennlinie (optional)', units.length)}</div>
      <Numbers values={[[ 'NPSH verfügbar', data?.available, 'm'], ['Differenz zu NPSH erforderlich', data?.margin, 'm']]} />
      <details className="pump-disclosure"><summary>NPSH₃ · 3 % Förderhöhenabfall</summary>
        <div className="pump-stack">
          <p className="field-description">NPSH₃ ist der Herstellerwert, bei dem Kavitation die Förderhöhe der ersten Stufe um 3 % senkt. Verwende den Wert für denselben Betriebspunkt und Höhenbezug.</p>
          {field('npsh3', 'NPSH₃ laut Pumpenkennlinie', units.length)}
          {finite(npsh3) && npsh3 < 0 && <WarningBox>Gib einen NPSH₃-Wert ab 0 m ein.</WarningBox>}
          <Numbers values={[[ 'Differenz zwischen NPSH verfügbar und NPSH₃', margin3, 'm']]} />
          {margin3 !== undefined && margin3 <= 0 && <WarningBox>Die verfügbare Zulaufhöhe liegt am oder unter dem NPSH₃-Wert.</WarningBox>}
        </div>
      </details>
      <p className="field-description">Der Rechner verwendet die Mitte des Saugflanschs als Höhenbezug. Verwende den erforderlichen NPSH-Wert für denselben Betriebspunkt und Höhenbezug.</p>
      {data && (data.available < 0 || (data.margin !== undefined && data.margin <= 0)) && <WarningBox>Die verfügbare Saughöhe ist unzureichend oder unterschreitet den eingegebenen Kennlinienwert.</WarningBox>}
    </div>
  );
}

export function PressurePanel({ project, result }: ProjectContext) {
  const [inverse, setInverse] = useState(false);
  const { field, value } = useFields();
  const rho = value('rho', project.fluid.density);
  const inlet = project.layout === 'closed-loop' ? project.loopReference ? project.loopBoundary : undefined : project.inlet;
  const v = value('v', result?.inlet?.velocity);
  const z = value('z', inlet?.elevation);
  const atmosphere = value('atmosphere', project.fluid.atmosphericPressure);
  const p = value('p', result?.inlet?.absolutePressure);
  const head = inverse ? value('h', result?.inlet?.totalHead) : headAtPressure(p, rho, v, z);
  const pressure = pressureAtHead(head, rho, v, z, atmosphere);
  const detailed = project.resistance.mode === 'sections' && project.resistance.suctionPercent === undefined && result?.modelledLossHead === result?.lossHead;
  const pipesById = new Map(project.pipes.map((pipe) => [pipe.id, pipe]));
  const firstAfterPump = result?.pipes.find(({ id }) => pipesById.get(id)?.side !== 'suction');
  let remaining = result?.inlet?.totalHead;
  const profile = detailed && result && remaining !== undefined && result.head >= 0 ? result.pipes.map((section) => {
    const pipe = pipesById.get(section.id);
    const start = remaining! + (section.id === firstAfterPump?.id ? result.head : 0);
    const end = start - section.lossHead;
    remaining = end;
    const pressureAt = (head: number, elevation?: number) => pressureAtHead(head, project.fluid.density, section.velocity, elevation, project.fluid.atmosphericPressure);
    return { section, end, startPressure: pressureAt(start, pipe?.startElevation), endPressure: pressureAt(end, pipe?.endElevation) };
  }) : [];
  return (
    <div className="pump-stack">
      <SelectField label="Gesuchte Druckgrösse" value={inverse ? 'pressure' : 'head'} onChange={(event) => setInverse(event.currentTarget.value === 'pressure')}>
        <option value="head">Totalenergiehöhe aus Absolutdruck</option><option value="pressure">Statischer Druck aus Totalenergiehöhe</option>
      </SelectField>
      <div className="pump-fields pump-form-row">{field('rho', 'Dichte ρ', units.density, project.fluid.density)}{field('v', 'Geschwindigkeit v', units.velocity, result?.inlet?.velocity)}{field('z', 'Punkthöhe z', units.length, inlet?.elevation)}
        {field('atmosphere', 'Atmosphärendruck', units.pressure, project.fluid.atmosphericPressure)}
        {inverse ? field('h', 'Absolute Totalenergiehöhe hₜₒₜ', units.length, result?.inlet?.totalHead) : field('p', 'Statischer Druck absolut', units.pressure, result?.inlet?.absolutePressure)}</div>
      <Numbers values={[[ 'Totalenergiehöhe', head, 'm'], ['Statischer Druck absolut', pressure && pressure.absolute / 1000, 'kPa'], ['Statischer Druck relativ', pressure && pressure.relative / 1000, 'kPa'], ['Geschwindigkeitsdruck', pressure && pressure.dynamic / 1000, 'kPa']]} />
      {pressure && pressure.absolute < 0 && <WarningBox>Die angegebenen Werte ergeben einen negativen Absolutdruck. Prüfe Druckbezug, Höhe und Geschwindigkeit.</WarningBox>}
      {profile.length > 0 && <details className="pump-disclosure"><summary>Druckverlauf entlang der Rohrabschnitte</summary>
        <div className="pump-stack"><p className="field-description">Die Pumpe erhöht die Totalenergiehöhe nach den saugseitigen Abschnitten. Die Anfangs- und Endhöhen bestimmen den örtlichen statischen Druck.</p>
          <DataTable caption="Druck und Totalenergie entlang der Anlage"><thead><tr><th scope="col">Abschnitt</th><th scope="col">Totalenergiehöhe am Ende [m]</th><th scope="col">Absolutdruck am Anfang [kPa]</th><th scope="col">Absolutdruck am Ende [kPa]</th></tr></thead><tbody>
            {profile.map(({ section, end, startPressure, endPressure }) => <tr key={section.id}><th scope="row">{section.name}</th><td>{fmt(end)}</td><td>{startPressure ? fmt(startPressure.absolute / 1000) : 'Anfangshöhe fehlt'}</td><td>{endPressure ? fmt(endPressure.absolute / 1000) : 'Endhöhe fehlt'}</td></tr>)}
          </tbody></DataTable></div>
      </details>}
    </div>
  );
}

function Triangle({ title, data }: { title: string; data: NonNullable<ReturnType<typeof velocityTriangle>> }) {
  const xMin = Math.min(0, data.rim, data.tangential);
  const xMax = Math.max(0, data.rim, data.tangential);
  const scale = 125 / (Math.max(xMax - xMin, Math.abs(data.meridional)) || 1);
  const x = (v: number) => 36 + (v - xMin) * scale;
  const y = (v: number) => 22 + (Math.max(0, data.meridional) - v) * scale;
  return <figure className="velocity-triangle"><figcaption>{title}</figcaption>
    <svg viewBox="0 0 200 185" role="img" aria-label={`${title}: u = ${fmt(data.rim)}, c = ${fmt(data.absolute)}, w = ${fmt(data.relative)} m/s`}>
      <line data-series="head" x1={x(0)} y1={y(0)} x2={x(data.rim)} y2={y(0)} />
      <line data-series="fittings" x1={x(0)} y1={y(0)} x2={x(data.tangential)} y2={y(data.meridional)} />
      <line data-series="dynamicHead" x1={x(data.rim)} y1={y(0)} x2={x(data.tangential)} y2={y(data.meridional)} />
      <text data-series="head" x="10" y="165">u</text><text data-series="fittings" x="35" y="165">c</text><text data-series="dynamicHead" x="60" y="165">w</text>
    </svg></figure>;
}

const impellerFields = [
  ['n', 'Drehzahl', units.speed], ['d1', 'Eintrittsdurchmesser D₁', units.length], ['d2', 'Austrittsdurchmesser D₂', units.length],
  ['cu1', 'Tangentialkomponente cᵤ₁', units.velocity], ['cm1', 'Meridiankomponente cₘ₁', units.velocity],
  ['cu2', 'Tangentialkomponente cᵤ₂', units.velocity], ['cm2', 'Meridiankomponente cₘ₂', units.velocity],
] as const;

export type ImpellerInputs = Partial<Record<typeof impellerFields[number][0], number | undefined>>;

export function impellerCalculations(values: ImpellerInputs) {
  const inlet = velocityTriangle(values.n, values.d1, values.cu1, values.cm1);
  const outlet = velocityTriangle(values.n, values.d2, values.cu2, values.cm2);
  return {
    inlet,
    outlet,
    eulerInlet: inlet ?? velocityTriangle(values.n, values.d1, values.cu1, 0),
    eulerOutlet: outlet ?? velocityTriangle(values.n, values.d2, values.cu2, 0),
  };
}

export function ImpellerPanel({ values, onChange }: { values: ImpellerInputs; onChange: (values: ImpellerInputs) => void }) {
  const { inlet, outlet, eulerInlet, eulerOutlet } = impellerCalculations(values);
  return (
    <div className="pump-stack">
      <div className="pump-fields pump-form-row">{impellerFields.map(([key, label, fieldUnits]) => (
        <QuantityField key={key} label={label} units={fieldUnits} value={values[key]} onValue={(value) => onChange({ ...values, [key]: value })}
          description={key === 'cu1' ? 'Die Voreinstellung 0 m/s entspricht einem Eintritt ohne Vordrall.' : undefined} />
      ))}</div>
      <Numbers values={[[ 'Euler-Förderhöhe', eulerHead(eulerInlet, eulerOutlet), 'm'], ['Relativgeschwindigkeit am Eintritt', inlet?.relative, 'm/s'], ['Relativgeschwindigkeit am Austritt', outlet?.relative, 'm/s']]} />
      {(inlet || outlet) && <div className="pump-fields">{inlet && <Triangle title="Geschwindigkeitsdreieck am Eintritt" data={inlet} />}{outlet && <Triangle title="Geschwindigkeitsdreieck am Austritt" data={outlet} />}</div>}
    </div>
  );
}

export function ViscosityPanel({ project }: ProjectContext) {
  const { field, value } = useFields();
  const viscosity = value('nu');
  const baseline = { ...project, target: 'head' as const };
  const current = calculateSystem(baseline).result;
  const comparison = finite(viscosity) && viscosity > 0 && project.resistance.mode === 'sections' && project.pipes.some((item) => item.enabled && item.frictionMode === 'auto')
    ? calculateSystem({ ...baseline, fluid: { ...project.fluid, viscosity, viscosityKind: 'kinematic' } }).result : undefined;
  const combined = mixture(value('liquid', project.fluid.density), value('solid', project.fluid.solidsDensity), value('fraction', project.fluid.solidsFraction));
  return (
    <div className="pump-stack">
      <div className="pump-fields pump-form-row">{field('nu', 'Vergleichswert kinematische Viskosität', units.kinematicViscosity)}</div>
      <Numbers values={[[ 'Gesamtverluste im aktuellen Medium', current?.lossHead, 'm'], ['Gesamtverluste bei eingegebener Viskosität', comparison?.lossHead, 'm']]} />
      <p className="field-description">Die Vergleichsrechnung ändert die Rohrreibung in Abschnitten mit automatischem λ. Sie setzt ein homogenes newtonsches Medium voraus.</p>
      <details className="pump-disclosure"><summary>Feststoffe und Mischungsdichte</summary>
        <div className="pump-stack"><div className="pump-fields pump-form-row">{field('liquid', 'Flüssigkeitsdichte ρF', units.density, project.fluid.density)}{field('solid', 'Feststoffdichte ρS', units.density, project.fluid.solidsDensity)}
          {field('fraction', 'Feststoffanteil am Volumen φ', units.percent, project.fluid.solidsFraction)}</div>
          <Numbers values={[[ 'Mischungsdichte', combined?.density, 'kg/m³'], ['Feststoffanteil an der Masse', combined && combined.massFraction * 100, '%']]} />
        </div>
      </details>
    </div>
  );
}

export function SurgePanel({ project }: ProjectContext) {
  const { field, value } = useFields();
  const data = waterHammer(value('rho', project.fluid.density), value('wave'), value('delta'), value('length'), value('time'));
  return (
    <div className="pump-stack">
      <div className="pump-fields pump-form-row">{field('rho', 'Dichte ρ', units.density, project.fluid.density)}{field('wave', 'Druckwellengeschwindigkeit a', units.velocity)}
        {field('delta', 'Geschwindigkeitsabnahme Δv', units.velocity)}{field('length', 'Länge der betroffenen Leitung L', units.length)}
        {field('time', 'Schliesszeit (optional)', [{ label: 's', factor: 1 }, { label: 'ms', factor: 0.001 }])}</div>
      <Numbers values={[[ 'Joukowsky-Druckänderung', data && data.change / 100000, 'bar'], ['Reflexionszeit', data?.reflectionTime, 's']]} />
      {data?.rapid === false && <WarningBox>Die Schliesszeit überschreitet die Reflexionszeit. Für diesen Vorgang ist der Joukowsky-Wert kein berechneter Spitzendruck.</WarningBox>}
    </div>
  );
}
