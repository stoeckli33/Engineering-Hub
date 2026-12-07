import { useMemo, useState } from 'react';
import { Button } from '../../components/Button';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { CalculationStep } from '../../components/CalculationStep';
import { InputField, SelectField } from '../../components/FormFields';
import { FlowArrow, PumpSymbol, TankSymbol } from './HydraulicSymbols';
import { HydraulicPlot, type PlotBand, type PlotSeries } from './HydraulicPlot';
import { circularArea, suctionLossAt, type SystemResult } from './hydraulics';
import { relativeHeights } from './hydraulicVisualData';
import type { HydraulicProject, PressureReference } from './model';
import { calculateNpsh, type NpshInput } from './npshCalculation';
import { sampleNpshCurve } from './npshCurve';
import { PointSourceField, PumpFormulas, PumpValues, sourceLabels, useOverrides, type PointSource, type PumpSources } from './PumpCalculationParts';
import { interpolateCurve, type PumpCurveData } from './pumpCharacteristics';
import { QuantityField } from './QuantityField';
import { finite } from './specialHydraulics';
import { TechnicalLabels, TechnicalVisual } from './TechnicalVisual';
import { formatNumber as fmt, gravity, units, type Unit } from './units';

type InletKind = 'open-tank' | 'closed-tank' | 'pipe-section';
type Field = 'flow' | 'density' | 'atmosphere' | 'vapour' | 'inletPressure-absolute' | 'inletPressure-gauge' | 'flangePressure-absolute' | 'flangePressure-gauge' | 'inletVelocity'
  | 'flangeVelocity' | 'area' | 'inletHeight' | 'flangeHeight' | 'loss' | 'required' | 'npsh3';
const pressureUnits = (reference: PressureReference) => units.pressure.map((unit) =>
  unit.label === 'bar' ? { ...unit, label: reference === 'absolute' ? 'bara' : 'barg' } : unit);

function SuctionSketch({ input, kind, flow, result }: { input: NpshInput; kind: InletKind; flow?: number; result: ReturnType<typeof calculateNpsh> }) {
  const [surface, flange] = relativeHeights([input.inletHeight, input.flangeHeight], 42, 102);
  const fromInlet = input.method === 'inlet';
  const tank = kind !== 'pipe-section' && fromInlet;
  const defined = fromInlet && finite(input.inletHeight) && finite(input.flangeHeight);
  const values = result.values;
  return <TechnicalVisual id="npshSuction">
    <svg className="technical-svg" viewBox="0 0 300 151" role="img" aria-label="Saugseite mit Pumpensaugflansch und Höhenbezug">
      {tank && <TankSymbol x={44} y={surface} closed={kind === 'closed-tank'} />}
      {fromInlet && <path className={defined ? undefined : 'tech-unknown'} d={'M' + (tank ? 78 : 31) + ' ' + (tank ? surface + 12 : surface) + 'L198 ' + flange} />}
      {!fromInlet && <path d={'M106 ' + flange + 'h92'} />}
      <path d={'M196 ' + (flange - 12) + 'v24m4-24v24'} />
      <PumpSymbol x={218} y={flange} /><FlowArrow x={139} y={128} />
      {defined && <path className="tech-flow" d={'M104 ' + Math.min(surface, flange) + 'V' + Math.max(surface, flange)} />}
      {fromInlet && <text x="28" y="147">Eintritt</text>}
      <text x="216" y="147" textAnchor="middle">Saugflansch</text>
    </svg>
    <TechnicalLabels values={[
      ['Q', finite(flow) ? flow * 3600 : undefined, 'm³/h'],
      [fromInlet ? 'pₑ absolut' : 'pₛ absolut', values ? values.absolute / 1000 : input.pressureReference === 'absolute' && finite(input.pressure) ? input.pressure / 1000 : undefined, 'kPa'],
      ['Dampfdruck p_d', finite(input.vapour) ? input.vapour / 1000 : undefined, 'kPa'],
      ['zₑ − zₛ', fromInlet ? values?.heightDifference : undefined, 'm'],
      ['Saugverlust', fromInlet ? input.suctionLoss : undefined, 'm'],
    ]} />
  </TechnicalVisual>;
}

function NpshDiagram({ samples, selectedFlow, available, required, margin, manualRequired, range }: {
  samples?: ReturnType<typeof sampleNpshCurve>;
  selectedFlow?: number;
  available?: number;
  required?: number;
  margin?: number;
  manualRequired: boolean;
  range: readonly [number, number];
}) {
  const series: PlotSeries[] = [];
  const plotPoints = samples?.points ?? [];
  if (plotPoints.some(({ available: value }) => finite(value))) {
    series.push({ key: 'head', title: 'NPSH vorhanden · Anlage', points: plotPoints.map(({ flow, available }) => ({ x: flow * 3600, y: available })) });
  }
  if (plotPoints.some(({ required: value }) => finite(value))) {
    series.push({ key: 'pump', title: 'NPSH erforderlich · Hersteller', points: plotPoints.map(({ flow, required }) => ({ x: flow * 3600, y: required })) });
  }
  if (finite(selectedFlow) && finite(available)) series.push({ key: 'soll', title: 'Gewählter Betriebspunkt', markers: true, points: [{ x: selectedFlow * 3600, y: available }] });
  if (finite(selectedFlow) && finite(required) && (manualRequired || !series.some(({ key }) => key === 'pump'))) {
    series.push({ key: 'bep', title: 'NPSH erforderlich · Einzelwert', markers: true, points: [{ x: selectedFlow * 3600, y: required }] });
  }
  if (samples?.intersections.length) series.push({ key: 'ist', title: 'Schnittpunkte', markers: true,
    points: samples.intersections.map(({ flow, value }) => ({ x: flow * 3600, y: value })) });
  const bands: PlotBand[] = plotPoints.flatMap((a, index) => {
    const b = plotPoints[index + 1];
    if (!finite(a.available) || !finite(a.required) || !finite(b?.available) || !finite(b?.required)) return [];
    return [{ x1: a.flow * 3600, x2: b.flow * 3600, a: a.available, b: b.available, c: b.required, d: a.required,
      positive: (a.available - a.required) + (b.available - b.required) > 0 }];
  });
  if (!series.length) return null;
  return <TechnicalVisual id="npshCurve">
    {!series.some(({ key }) => key === 'head') && <p className="field-description">Die Eingangsdaten gelten am gewählten Volumenstrom. Eine Anlagenkennlinie benötigt auswertbare Saugverluste und eine volumenstromabhängige Eintrittsgeschwindigkeit.</p>}
    <HydraulicPlot title="NPSH vorhanden und erforderlich über dem Volumenstrom" xLabel="Q [m³/h]" yLabel="NPSH [m]" series={series} bands={bands} xRange={[range[0] * 3600, range[1] * 3600]} />
    {finite(margin) && <p className="field-description">ΔNPSH am gewählten Betriebspunkt · {fmt(margin)} m</p>}
    {bands.length > 0 && <p className="field-description">Grün markiert eine positive NPSH-Differenz, Rot eine Differenz von null oder darunter. Die Flächen beziehen sich auf die Herstellerkennlinie.</p>}
    {samples?.overlap && <p className="field-description">Die beiden Kennlinien stimmen in einem Teilbereich überein.</p>}
    {samples?.intersections.length ? <p className="field-description">Schnittpunkte bei {samples.intersections.map(({ flow }) => fmt(flow * 3600) + ' m³/h').join(', ')}.</p> : null}
  </TechnicalVisual>;
}

export function NpshPanel({ project, sources, curve, range, plantResult, individualSuctionRequired }: {
  project: HydraulicProject; sources: PumpSources; curve?: PumpCurveData; range: readonly [number, number]; plantResult?: SystemResult;
  individualSuctionRequired?: boolean;
}) {
  const [source, setSource] = useState<PointSource>('soll');
  const [method, setMethod] = useState<NpshInput['method']>('inlet');
  const [adopt, setAdopt] = useState(true);
  const [modelLoss, setModelLoss] = useState(true);
  const [readManufacturer, setReadManufacturer] = useState(true);
  const [inletKind, setInletKind] = useState<InletKind>();
  const [basis, setBasis] = useState<PressureReference>();
  const edits = useOverrides<Field>();
  const inlet = adopt ? (project.layout === 'open-path' ? project.inlet : project.loopReference ? project.loopBoundary : undefined) : undefined;
  const chosen = source === 'manual' ? undefined : sources[source];
  const fromInlet = method === 'inlet';
  const kind = inletKind ?? (inlet?.kind === 'closed-tank' ? 'closed-tank' : inlet?.kind === 'open-tank' ? 'open-tank' : 'pipe-section');
  const projectInlet = inlet?.kind === kind ? inlet : undefined;
  const reference = basis ?? (fromInlet && kind !== 'open-tank' ? projectInlet?.pressureReference ?? 'absolute' : 'absolute');
  const effectiveReference = fromInlet && kind === 'open-tank' ? 'absolute' : reference;
  const projectFlow = chosen?.flow ?? (source === 'soll' ? project.flow : undefined);
  const flow = edits.value('flow', projectFlow);
  const density = edits.value('density', adopt ? project.fluid.density : undefined);
  const atmosphere = edits.value('atmosphere', adopt ? project.fluid.atmosphericPressure : undefined);
  const suctionFluid = { ...project.fluid, density };
  const modelEnabled = !individualSuctionRequired && project.resistance.mode === 'sections' && project.resistance.suctionPercent === undefined;
  const automaticLoss = fromInlet && modelLoss && modelEnabled && finite(flow) ? suctionLossAt(project, flow, suctionFluid) : undefined;
  const firstDiameter = project.pipes.find((pipe) => pipe.enabled && pipe.side === 'suction')?.diameter;
  const boreArea = adopt && kind === 'pipe-section' && finite(firstDiameter) && firstDiameter > 0 ? circularArea(firstDiameter) : undefined;
  const referenceArea = projectInlet?.area ?? boreArea;
  const area = edits.value('area', referenceArea);
  const velocityAt = (q?: number) => kind !== 'pipe-section' ? 0 : finite(area) && area > 0 && finite(q) ? q / area : undefined;
  const pressureKey: Field = (fromInlet ? 'inletPressure-' : 'flangePressure-') + effectiveReference as Field;
  const velocityKey = fromInlet ? 'inletVelocity' : 'flangeVelocity';
  const solvesPressure = project.target === 'inlet-pressure' && project.layout === 'open-path';
  const solvedPressure = solvesPressure && projectInlet && flow === plantResult?.flow ? plantResult?.inlet?.absolutePressure : undefined;
  const suppliedPressure = solvesPressure ? solvedPressure : projectInlet?.pressure;
  const suppliedReference = solvesPressure ? 'absolute' : projectInlet?.pressureReference;
  const pressureFallback = fromInlet && effectiveReference === suppliedReference ? suppliedPressure
    : fromInlet && finite(suppliedPressure) && finite(atmosphere) ? suppliedPressure + (effectiveReference === 'absolute' ? atmosphere : -atmosphere)
      : undefined;
  const requiredCurve = curve?.series.required ?? [];
  const manufacturerValue = readManufacturer && finite(flow) ? interpolateCurve(requiredCurve, flow) : undefined;
  const fields: NpshInput = {
    method, density, atmosphere, pressureReference: effectiveReference,
    pressure: fromInlet && kind === 'open-tank' ? atmosphere : edits.value(pressureKey, pressureFallback),
    vapour: edits.value('vapour', adopt ? project.fluid.vaporPressure : undefined),
    velocity: edits.value(velocityKey, fromInlet ? velocityAt(flow) : undefined),
    inletHeight: edits.value('inletHeight', inlet?.elevation),
    flangeHeight: edits.value('flangeHeight', adopt ? project.pumpElevation : undefined),
    suctionLoss: modelLoss && modelEnabled ? automaticLoss : edits.value('loss'),
    required: edits.value('required', manufacturerValue),
  };
  const result: ReturnType<typeof calculateNpsh> = flow !== undefined && (!finite(flow) || flow < 0)
    ? { state: 'invalid', message: 'Der Volumenstrom muss endlich und nichtnegativ sein.' } : calculateNpsh(fields);
  const values = result.values;
  const localVelocity = fromInlet && (kind !== 'pipe-section' || (finite(area) && area > 0));
  const hasFixedSuctionLoss = project.pipes.some((pipe) => pipe.enabled && pipe.side === 'suction' && pipe.fittings.some((element) =>
    element.enabled && (element.method === 'pressure' || element.method === 'head') && element.value !== 0));
  const pressureKnownAcrossFlows = solvedPressure === undefined || edits.hasOverride(pressureKey);
  const canSample = fromInlet && pressureKnownAcrossFlows && localVelocity && !edits.hasOverride('inletVelocity')
    && modelLoss && modelEnabled && !hasFixedSuctionLoss;
  // The selected point can lie outside the default plotting window without extending any manufacturer series.
  const plotRange = [finite(flow) && flow >= 0 ? Math.min(range[0], flow) : range[0], finite(flow) ? Math.max(range[1], flow) : range[1]] as const;
  const samples = useMemo(() => {
    if (canSample) return sampleNpshCurve(plotRange, requiredCurve, (q) => ({
      ...fields, velocity: velocityAt(q), suctionLoss: suctionLossAt(project, q, suctionFluid), required: undefined,
    }));
    if (requiredCurve.length) return { points: requiredCurve.map(({ flow, value }) => ({ flow, required: value, available: undefined })), intersections: [], overlap: false };
  }, [project, curve, canSample, density, fields.pressure, fields.atmosphere, fields.vapour, fields.flangeHeight, fields.inletHeight, fields.pressureReference, area, kind, plotRange[0], plotRange[1]]);

  const field = (key: Field, label: string, fieldUnits: readonly Unit[], fallback?: number, from = 'Projekt') =>
    <QuantityField key={key} label={label} value={edits.value(key, fallback)} units={fieldUnits} onValue={(value) => edits.set(key, value)}
      description={edits.description(key, fallback, from)} />;
  const parameter = (key: Field, label: string, fieldUnits: readonly Unit[], fallback?: number, from?: string) =>
    ({ missing: !finite(fallback), control: field(key, label, fieldUnits, fallback, from) });
  const parameters = [
    parameter('flow', 'Volumenstrom Q', units.flow, projectFlow, sourceLabels[source]),
    parameter('density', 'Dichte ρ', units.density, adopt ? project.fluid.density : undefined),
    parameter('vapour', 'Absoluter Dampfdruck p_d', pressureUnits('absolute'), adopt ? project.fluid.vaporPressure : undefined),
    ...((reference === 'gauge' || (fromInlet && kind === 'open-tank'))
      ? [parameter('atmosphere', 'Absoluter Atmosphärendruck', pressureUnits('absolute'), adopt ? project.fluid.atmosphericPressure : undefined)] : []),
    ...((!fromInlet || kind !== 'open-tank')
      ? [parameter(pressureKey, fromInlet ? 'Statischer Eintrittsdruck pₑ' : 'Statischer Saugflanschdruck pₛ', pressureUnits(effectiveReference), pressureFallback)] : []),
    parameter(velocityKey, fromInlet ? 'Eintrittsgeschwindigkeit vₑ' : 'Geschwindigkeit am Saugflansch vₛ',
      units.velocity, fromInlet ? velocityAt(flow) : undefined, kind === 'pipe-section' ? 'Volumenstrom und Bezugsfläche' : 'Eintrittsmodell'),
    ...(fromInlet ? [
      parameter('inletHeight', 'Geodätische Eintrittshöhe zₑ', units.length, inlet?.elevation),
      parameter('flangeHeight', 'Höhe Saugflanschmitte zₛ', units.length, adopt ? project.pumpElevation : undefined),
    ] : []),
  ];

  function reset() {
    edits.reset();
    setSource('soll');
    setMethod('inlet');
    setAdopt(true);
    setModelLoss(true);
    setReadManufacturer(true);
    setInletKind(undefined);
    setBasis(undefined);
  }

  const npsh3 = edits.value('npsh3');
  const margin3 = values && finite(npsh3) && npsh3 >= 0 ? values.available - npsh3 : undefined;
  return <CalculationTemplate resultsBelowInputs visual={<SuctionSketch input={fields} kind={kind} flow={flow} result={result} />}
    inputs={<div className="pump-stack">
      {individualSuctionRequired && <p className="field-description">Bei parallelen Pumpen gelten unterschiedliche Saugbedingungen. Gib Teilstrom, NPSH erforderlich und die Saugdaten für die einzelne Pumpe ein.</p>}
      <p className="field-description">{source === 'manual' ? 'Volumenstrom manuell vorgeben.' : sourceLabels[source] + ' · vorhandene Werte werden übernommen.'}
        {fromInlet && kind === 'pipe-section' && referenceArea === boreArea && finite(boreArea) ? ' Für vₑ gilt der Querschnitt des ersten Saugrohrs.' : ''}</p>
      {parameters.filter(({ missing }) => missing).map(({ control }) => control)}
      {fromInlet && (modelLoss && modelEnabled
        ? automaticLoss === undefined && <p className="field-description">Für den Saugverlust fehlen gültige Saugabschnitte oder ein Volumenstrom.</p>
        : field('loss', 'Verlusthöhe bis zum Saugflansch', units.length))}
      <details className="pump-disclosure"><summary>Ergänzungen und übernommene Werte</summary>
        <div className="pump-stack">
      <SelectField label="NPSH-Berechnungsbezug" value={method} onChange={(event) => { setMethod(event.currentTarget.value as NpshInput['method']); setBasis(undefined); }}>
        <option value="inlet">Vom Eintritt bis zum Saugflansch</option><option value="flange">Direkt am Saugflansch</option>
      </SelectField>
      <PointSourceField value={source} sources={sources} hasProjectFlow={finite(project.flow)} onChange={(next) => {
        setSource(next);
        if (readManufacturer) edits.clear('flow', 'required');
        else edits.clear('flow');
      }} />
      <InputField type="checkbox" label="Anlagenwerte für Stoff- und Bezugsdaten übernehmen" checked={adopt} onChange={(event) => setAdopt(event.currentTarget.checked)} />
      {fromInlet && <SelectField label="Eintrittsart" value={kind} onChange={(event) => setInletKind(event.currentTarget.value as InletKind)}>
        <option value="open-tank">Offener Behälter</option><option value="closed-tank">Geschlossener Behälter</option><option value="pipe-section">Rohrquerschnitt</option>
      </SelectField>}
      {(!fromInlet || kind !== 'open-tank') && <SelectField label="Druckbezug" value={reference} onChange={(event) => setBasis(event.currentTarget.value as PressureReference)}>
        <option value="absolute">Absolutdruck</option><option value="gauge">Relativdruck</option>
      </SelectField>}
      {fromInlet && kind === 'pipe-section' && field('area', 'Eintrittsquerschnitt Aₑ (optional)', units.area, referenceArea)}
      {parameters.filter(({ missing }) => !missing).map(({ control }) => control)}
      {fromInlet && <>
        <InputField type="checkbox" label="Saugverluste für den gewählten Volumenstrom aus den Saugabschnitten ermitteln" checked={modelLoss && modelEnabled} disabled={!modelEnabled} onChange={(event) => setModelLoss(event.currentTarget.checked)} />
        {!modelEnabled && !individualSuctionRequired && <p className="field-description">Das gewählte Widerstandsmodell weist keine einzeln berechneten Saugverluste aus. Gib den Saugverlust für diesen Punkt manuell ein.</p>}
      </>}
      {requiredCurve.length > 0 && <InputField type="checkbox" label="NPSH erforderlich aus der Pumpenkennlinie übernehmen" checked={readManufacturer} onChange={(event) => setReadManufacturer(event.currentTarget.checked)} />}
      {field('required', 'NPSH erforderlich (optional)', units.length, manufacturerValue, 'der Pumpenkennlinie')}
      <details className="pump-disclosure"><summary>NPSH₃ · 3 % Förderhöhenabfall</summary>
        <CalculationTemplate inputs={<><p className="field-description">Kennlinienwert der Pumpe bei 3 % Förderhöhenabfall der ersten Stufe durch Kavitation.</p>
          {field('npsh3', 'NPSH₃ laut Hersteller', units.length)}</>} />
      </details>
      <div><Button variant="secondary" onClick={reset}>Zurücksetzen</Button></div>
        </div>
      </details>
    </div>}
    formulas={<PumpFormulas ids={[fromInlet ? 'npsh-inlet' : 'npsh-flange', 'npsh-comparison', ...(fromInlet ? ['npsh-height'] : [])]} />}
    results={<div className="pump-stack">
      <PumpValues state={result.state} values={[
        ['NPSH vorhanden', values?.available, 'm', true],
        ['NPSH erforderlich', fields.required, 'm'],
        ['NPSH-Differenz', values?.margin, 'm', true],
        ...(fromInlet ? [['Maximale theoretische Saugflanschhöhe', values?.maxHeight, 'm'] as const] : []),
        ...(npsh3 !== undefined ? [['Differenz zu NPSH₃', margin3, 'm'] as const] : []),
      ]} />
      {values?.maxHeight !== undefined && <p className="field-description">Grenzwert ohne Sicherheitsreserve bei unveränderten Saugverlusten. Bei geänderter Leitungsführung müssen die Saugabschnitte neu ausgewertet werden.</p>}
      {margin3 !== undefined && margin3 <= 0 && <CalculationStatus state="invalid">NPSH vorhanden erreicht oder unterschreitet den eingegebenen NPSH₃-Wert.</CalculationStatus>}
      {npsh3 !== undefined && (!finite(npsh3) || npsh3 < 0) && <CalculationStatus state="invalid">NPSH₃ muss endlich und nichtnegativ sein.</CalculationStatus>}
    </div>}
    status={<CalculationStatus state={result.state}>{result.message} {values?.margin !== undefined && values.margin > 0 ? 'Eine positive Differenz garantiert keinen kavitationsfreien Betrieb.' : ''}</CalculationStatus>}
    trace={values && <div className="pump-stack">
      <CalculationStep formula={fromInlet ? 'NPSH_A = (pₑ − p_d)/(ρ·g) + vₑ²/(2·g) + (zₑ − zₛ) − ΣHᵥ,S' : 'NPSH_A = (pₛ − p_d)/(ρ·g) + vₛ²/(2·g)'}
        substituted={[
          { text: '(' + fmt(values.absolute) + ' Pa − ' + fmt(fields.vapour!) + ' Pa)/(' + fmt(density!) + ' kg/m³ · ' + gravity + ' m/s²)' },
          { text: '+' }, { text: '(' + fmt(fields.velocity!) + ' m/s)²/(2·' + gravity + ' m/s²)' },
          ...(fromInlet ? [{ text: '+' }, { text: '(' + fmt(fields.inletHeight!) + ' m − ' + fmt(fields.flangeHeight!) + ' m)' }, { text: '−' }, { text: fmt(values.loss) + ' m' }] : []),
        ]} result={fmt(values.available) + ' m'} state={result.state} />
      {effectiveReference === 'gauge' && <CalculationStep formula="p_abs = p_rel + p_atm"
        substituted={fmt(fields.pressure!) + ' Pa + ' + fmt(fields.atmosphere!) + ' Pa'}
        result={fmt(values.absolute) + ' Pa'} state={result.state} />}
      {values.margin !== undefined && <CalculationStep formula="ΔNPSH = NPSH_A − NPSH_R" substituted={fmt(values.available) + ' m − ' + fmt(values.required!) + ' m'}
        result={fmt(values.margin) + ' m'} state={result.state} />}
      {values.maxHeight !== undefined && <CalculationStep formula="zₛ,max = zₑ + H_p + H_vel − ΣHᵥ,S − NPSH_R"
        substituted={fmt(fields.inletHeight!) + ' m + ' + fmt(values.pressureHead) + ' m + ' + fmt(values.velocityHead) + ' m − ' + fmt(values.loss) + ' m − ' + fmt(values.required!) + ' m'}
        result={fmt(values.maxHeight) + ' m'} state="pending" />}
    </div>}
    diagrams={<NpshDiagram samples={samples} selectedFlow={flow} available={values?.available} required={fields.required} margin={values?.margin}
      manualRequired={manufacturerValue === undefined || edits.hasOverride('required')} range={plotRange} />}
  />;
}
