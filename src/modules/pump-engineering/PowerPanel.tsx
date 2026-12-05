import { useState } from 'react';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { CalculationStep } from '../../components/CalculationStep';
import { SelectField } from '../../components/FormFields';
import { FlowArrow, PumpSymbol } from './HydraulicSymbols';
import type { HydraulicProject } from './model';
import { PointSourceField, PumpFormulas, PumpValues, sourceLabels, useOverrides, type PointSource, type PumpSources } from './PumpCalculationParts';
import { solvePumpPower, type PowerInput, type PowerTarget } from './pumpPower';
import { QuantityField } from './QuantityField';
import { TechnicalLabels, TechnicalVisual } from './TechnicalVisual';
import { formatNumber as fmt, gravity, units, type Unit } from './units';

const targets: Record<PowerTarget, string> = {
  hydraulic: 'Hydraulische Leistung P_hyd',
  shaft: 'Pumpenwellenleistung P_W',
  efficiency: 'Pumpenwirkungsgrad η_P',
  loss: 'Verlustleistung P_V',
};
const kW = (value?: number) => value === undefined ? undefined : value / 1000;

export function PowerPanel({ project, sources }: { project: HydraulicProject; sources: PumpSources }) {
  const [target, setTarget] = useState<PowerTarget>('hydraulic');
  const [source, setSource] = useState<PointSource>('soll');
  const [direct, setDirect] = useState(false);
  const edits = useOverrides<keyof PowerInput>();
  const point = source === 'manual' ? undefined : sources[source];
  const fallback: PowerInput = {
    ...point, flow: point?.flow ?? (source === 'soll' ? project.flow : undefined),
    density: source === 'manual' ? undefined : project.fluid.density,
  };
  const useDirect = target !== 'hydraulic' && direct;
  const flow = edits.value('flow', fallback.flow);
  const head = edits.value('head', fallback.head);
  const hydraulic = useDirect ? edits.value('hydraulic') : undefined;
  const zeroHydraulic = useDirect ? hydraulic === 0 : flow === 0 || head === 0;
  const shaftField = target === 'efficiency' || target === 'loss' || (target === 'shaft' && zeroHydraulic);
  const efficiencyField = target === 'shaft' && !shaftField && fallback.shaft === undefined;
  const input = {
    flow, head, hydraulic, density: edits.value('density', fallback.density),
    shaft: shaftField ? edits.value('shaft', fallback.shaft) : fallback.shaft,
    efficiency: efficiencyField ? edits.value('efficiency', fallback.efficiency) : fallback.efficiency,
  };
  const calculation = solvePumpPower(target, input);
  const result = calculation.values;
  const field = (key: keyof PowerInput, label: string, fieldUnits: readonly Unit[]) =>
    <QuantityField key={key} label={label} value={input[key]} units={fieldUnits} onValue={(value) => edits.set(key, value)}
      description={edits.description(key, fallback[key], sourceLabels[source])} />;
  const parameter = (key: keyof PowerInput, label: string, fieldUnits: readonly Unit[]) =>
    ({ missing: fallback[key] === undefined, control: field(key, label, fieldUnits) });
  const parameters = [
    ...(useDirect ? [parameter('hydraulic', 'Hydraulische Leistung P_hyd', units.power)] : [
      parameter('flow', 'Volumenstrom Q', units.flow),
      parameter('head', 'Förderhöhe H', units.length),
      parameter('density', 'Dichte ρ', units.density),
    ]),
    ...(efficiencyField ? [parameter('efficiency', 'Pumpenwirkungsgrad η_P', units.percent)] : []),
    ...(shaftField ? [parameter('shaft', 'Pumpenwellenleistung P_W', units.power)] : []),
  ];

  function reset() {
    setSource('soll');
    setTarget('hydraulic');
    setDirect(false);
    edits.reset();
  }

  return <CalculationTemplate onReset={reset} resultsBelowInputs visual={
    <TechnicalVisual id="powerPump">
      <svg className="technical-svg" viewBox="0 0 300 123" role="img" aria-label="Pumpe mit mechanischem Antrieb und Strömungsrichtung">
        <path d="M29 65h81M144 65h126M127 45V31m-24 0V9h48v22Zm14-11h20" />
        <PumpSymbol x={127} y={65} /><FlowArrow x={51} y={65} /><FlowArrow x={184} y={65} />
        <text x="38" y="98">Q · ρ</text><text x="155" y="21">P<tspan baselineShift="sub">W</tspan></text><text x="210" y="98">H</text>
      </svg>
      <TechnicalLabels values={[
        ['Q', input.flow === undefined ? undefined : input.flow * 3600, 'm³/h'], ['ρ', input.density, 'kg/m³'],
        ['H', input.head, 'm'], ['P_W', kW(result?.shaft), 'kW'],
      ]} />
    </TechnicalVisual>
  } inputs={<div className="pump-stack">
    <SelectField label="Gesuchte Leistungsgrösse" value={target} onChange={(event) => setTarget(event.currentTarget.value as PowerTarget)}>
      {(Object.keys(targets) as PowerTarget[]).map((key) => <option key={key} value={key}>{targets[key]}</option>)}
    </SelectField>
    {parameters.filter(({ missing }) => missing).map(({ control }) => control)}
    {source !== 'manual' && <p className="field-description">{sourceLabels[source]} · vorhandene Werte werden übernommen.</p>}
    <details className="pump-disclosure"><summary>Berechnungsoptionen und übernommene Werte</summary>
      <div className="pump-stack">
    <PointSourceField sources={sources} value={source} hasProjectFlow={project.flow !== undefined} onChange={(value) => { setSource(value); edits.reset(); }} />
    {target !== 'hydraulic' && <SelectField label="Eingabe der hydraulischen Leistung" value={direct ? 'direct' : 'energy'} onChange={(event) => setDirect(event.currentTarget.value === 'direct')}>
      <option value="energy">Aus Q, H und Dichte</option><option value="direct">Direkt in kW</option>
    </SelectField>}
    {parameters.filter(({ missing }) => !missing).map(({ control }) => control)}
    {target === 'shaft' && !shaftField && fallback.shaft !== undefined && <p className="field-description">Wellenleistung aus der Pumpenkennlinie am gewählten Betriebspunkt.</p>}
      </div>
    </details>
  </div>} formulas={<PumpFormulas ids={['power-hydraulic', 'power-shaft', 'power-efficiency', 'power-loss']} />}
    results={<PumpValues state={calculation.state} values={[
      ['Hydraulische Leistung', kW(result?.hydraulic), 'kW', target === 'hydraulic'],
      ['Pumpenwellenleistung', kW(result?.shaft), 'kW', target === 'shaft'],
      ['Verlustleistung', kW(result?.loss), 'kW'],
      ['Pumpenwirkungsgrad', result?.efficiency === undefined ? undefined : result.efficiency * 100, '%', target === 'efficiency'],
    ]} />}
    status={<CalculationStatus state={calculation.state}>{calculation.message}</CalculationStatus>}
    trace={result && <div className="pump-stack">
      {calculation.usedHydraulics && <CalculationStep formula="P_hyd = ρ·g·Q·H"
        substituted={fmt(input.density!) + ' kg/m³ · ' + gravity + ' m/s² · ' + fmt(input.flow!) + ' m³/s · ' + fmt(input.head!) + ' m'}
        result={fmt(kW(result.hydraulic)!) + ' kW'} state={calculation.state}>
        <p className="field-description">{fmt(input.flow! * 3600)} m³/h ÷ 3600 = {fmt(input.flow!)} m³/s. Watt ÷ 1000 ergibt Kilowatt.</p>
      </CalculationStep>}
      {result.shaft !== undefined && input.shaft === undefined && input.efficiency !== undefined && <CalculationStep formula="P_W = P_hyd/η_P"
        substituted={fmt(kW(result.hydraulic)!) + ' kW/' + fmt(input.efficiency)} result={fmt(kW(result.shaft)!) + ' kW'} state={calculation.state} />}
      {result.efficiency !== undefined && input.shaft !== undefined && <CalculationStep formula="η_P = P_hyd/P_W"
        substituted={fmt(kW(result.hydraulic)!) + ' kW/' + ('(' + fmt(kW(result.shaft)!) + ' kW)')} result={fmt(result.efficiency * 100) + ' %'} state={calculation.state} />}
      {result.loss !== undefined && <CalculationStep formula="P_V = P_W − P_hyd"
        substituted={fmt(kW(result.shaft)!) + ' kW − ' + fmt(kW(result.hydraulic)!) + ' kW'} result={fmt(kW(result.loss)!) + ' kW'} state={calculation.state} />}
    </div>}
    diagrams={result?.efficiency !== undefined && result.loss !== undefined && <TechnicalVisual id="powerBalance">
      <div className="power-flow" role="img" aria-label={'Hydraulische Nutzleistung ' + fmt(result.efficiency * 100) + ' %, Pumpenverluste ' + fmt((1 - result.efficiency) * 100) + ' %'}>
        <span style={{ inlineSize: (result.efficiency * 100) + '%' }} /><span />
      </div>
      <p className="field-description">Wellenleistung = hydraulische Nutzleistung + Pumpenverluste</p>
      <TechnicalLabels values={[
        ['Hydraulische Nutzleistung · ' + fmt(result.efficiency * 100) + ' %', kW(result.hydraulic), 'kW'],
        ['Pumpenverluste · ' + fmt((1 - result.efficiency) * 100) + ' %', kW(result.loss), 'kW'],
      ]} />
    </TechnicalVisual>}
  />;
}
