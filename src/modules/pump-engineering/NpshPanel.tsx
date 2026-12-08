import { useMemo } from 'react';
import { Button } from '../../components/Button';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { CalculationStep } from '../../components/CalculationStep';
import { SelectField } from '../../components/FormFields';
import { IconButton } from '../../components/IconButton';
import { FlowArrow, PumpSymbol, TankSymbol } from './HydraulicSymbols';
import { HydraulicPlot, type PlotBand, type PlotSeries } from './HydraulicPlot';
import type { SystemResult } from './hydraulics';
import { relativeHeights } from './hydraulicVisualData';
import type { HydraulicProject, NpshField, NpshSettings, PressureReference } from './model';
import { calculateNpsh, type NpshInput } from './npshCalculation';
import { sampleNpshCurve } from './npshCurve';
import { resolveNpshInputs, restoreNpshLinks, type InletKind } from './npshInputs';
import { PumpFormulas, PumpValues, sourceLabels, type PointSource, type PumpSources } from './PumpCalculationParts';
import type { PumpCurveData } from './pumpCharacteristics';
import { QuantityField } from './QuantityField';
import { finite } from './specialHydraulics';
import { TechnicalLabels, TechnicalVisual } from './TechnicalVisual';
import { formatNumber as fmt, gravity, units, type Unit } from './units';
import { waterSaturationSource } from './waterSaturation';
import './npsh-layout.css';

const pressureUnits = (reference: PressureReference) => units.pressure.map((unit) =>
  unit.label === 'bar' ? { ...unit, label: reference === 'absolute' ? 'bara' : 'barg' } : unit);

function SuctionSketch({ input, kind, flow, result }: { input: NpshInput; kind: InletKind; flow?: number; result: ReturnType<typeof calculateNpsh> }) {
  const [surface, flange] = relativeHeights([input.heightDifference, 0], 42, 102);
  const fromInlet = input.method === 'inlet';
  const tank = kind !== 'pipe-section' && fromInlet;
  const defined = fromInlet && finite(input.heightDifference);
  const values = result.values;
  return <TechnicalVisual id="npshSuction" permanent>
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
      ['zₑ − zₛ', fromInlet ? input.heightDifference : undefined, 'm'],
      ['Δzᵣₑf', input.referenceOffset || undefined, 'm'],
      ['Saugverlust', fromInlet ? input.suctionLoss : undefined, 'm'],
    ]} />
  </TechnicalVisual>;
}

function NpshDiagram({ samples, selectedFlow, available, required, margin, manualRequired, range, method }: {
  samples?: ReturnType<typeof sampleNpshCurve>;
  selectedFlow?: number;
  available?: number;
  required?: number;
  margin?: number;
  manualRequired: boolean;
  range: readonly [number, number];
  method: NpshInput['method'];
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
    {!series.some(({ key }) => key === 'head') && <p className="field-description">{method === 'flange'
      ? 'Der statische Saugdruck gilt am gewählten Betriebspunkt.'
      : 'Eine Anlagenkennlinie benötigt auswertbare Saugverluste und eine bekannte Eintrittsgeschwindigkeit über dem Volumenstrom.'}</p>}
    <HydraulicPlot title="NPSH vorhanden und erforderlich über dem Volumenstrom" xLabel="Q [m³/h]" yLabel="NPSH [m]" series={series} bands={bands} xRange={[range[0] * 3600, range[1] * 3600]} />
    {finite(margin) && <p className="field-description">ΔNPSH am gewählten Betriebspunkt · {fmt(margin)} m</p>}
    {bands.length > 0 && <p className="field-description">Grün markiert eine positive NPSH-Differenz, Rot eine Differenz von null oder darunter. Die Flächen beziehen sich auf die Herstellerkennlinie.</p>}
    {samples?.overlap && <p className="field-description">Die beiden Kennlinien stimmen in einem Teilbereich überein.</p>}
    {samples?.intersections.length ? <p className="field-description">Schnittpunkte bei {samples.intersections.map(({ flow }) => fmt(flow * 3600) + ' m³/h').join(', ')}.</p> : null}
  </TechnicalVisual>;
}

function LinkControl({ label, restore, linked }: { label: string; restore: () => void; linked: boolean }) {
  return <IconButton icon="link" className="npsh-link-button" label={label} data-linked={linked || undefined} onClick={restore} />;
}

const emptySettings: NpshSettings = {};

export function NpshPanel({ project, sources, curve, range, plantResult, individualSuctionRequired, onSettingsChange }: {
  project: HydraulicProject; sources: PumpSources; curve?: PumpCurveData; range: readonly [number, number]; plantResult?: SystemResult;
  individualSuctionRequired?: boolean;
  onSettingsChange: (settings: NpshSettings) => void;
}) {
  const settings = project.npsh ?? emptySettings;
  const context = useMemo(() => ({ project, sources, requiredCurve: curve?.series.required ?? [], plantResult, individualSuctionRequired }),
    [project, sources, curve, plantResult, individualSuctionRequired]);
  const data = useMemo(() => resolveNpshInputs(context, settings), [context, settings]);
  const { input, flow, kind, fallback, pressureKey, velocityKey, source } = data;
  const { method, pressureReference, density } = input;
  const fromInlet = method === 'inlet';
  const inputError = flow !== undefined && (!finite(flow) || flow < 0) ? 'Der Volumenstrom muss endlich und nichtnegativ sein.'
    : data.invalidBreakdown ? 'Rohrreibungs- und Einzelverluste müssen endlich und nichtnegativ sein.' : undefined;
  const result: ReturnType<typeof calculateNpsh> = inputError ? { state: 'invalid', message: inputError } : calculateNpsh(input);
  const values = result.values;
  const plotMin = finite(flow) && flow >= 0 ? Math.min(range[0], flow) : range[0];
  const plotMax = finite(flow) ? Math.max(range[1], flow) : range[1];
  const samples = useMemo(() => {
    if (data.atFlow) return sampleNpshCurve([plotMin, plotMax], context.requiredCurve, data.atFlow);
    return context.requiredCurve.length ? {
      points: context.requiredCurve.map(({ flow, value }) => ({ flow, required: value, available: undefined })),
      intersections: [], overlap: false,
    } : undefined;
  }, [data.atFlow, context.requiredCurve, plotMin, plotMax]);

  function restore(key: NpshField) {
    const overrides = { ...settings.overrides };
    delete overrides[key];
    onSettingsChange({ ...settings, overrides });
  }

  function selectSource(next: PointSource | 'auto') {
    const overrides = { ...settings.overrides };
    if (next !== 'manual') delete overrides.flow;
    onSettingsChange({ ...settings, source: next === 'auto' ? undefined : next, overrides });
  }

  const field = (key: NpshField, label: string, fieldUnits: readonly Unit[], origin = 'Aus Anlagenberechnung', hint?: string) => {
    const available = finite(fallback[key]);
    const linked = available && !data.overridden(key);
    const sourceText = linked ? origin : data.overridden(key) ? 'Manuelle Eingabe' : undefined;
    return <div key={key} className="npsh-field" data-linked={linked || undefined} data-linkable={available || undefined}>
      <QuantityField label={label} value={data.value(key)} units={fieldUnits} description={[sourceText, hint].filter(Boolean).join(' · ') || undefined}
        onValue={(value) => onSettingsChange({ ...settings, overrides: { ...settings.overrides, [key]: value ?? null } })} />
      {available && <LinkControl label={label + ' automatisch übernehmen'} linked={linked} restore={() => restore(key)} />}
    </div>;
  };

  const mediumKnown = project.fluid.name.trim().length > 0;
  const mediumLinked = mediumKnown && settings.medium === undefined;
  const npsh3 = data.value('npsh3');
  const margin3 = values && finite(npsh3) && npsh3 >= 0 ? values.available - npsh3 : undefined;
  const pressureName = data.openTank ? 'Absoluter Eintrittsdruck pₑ (Atmosphärendruck)'
    : fromInlet ? 'Statischer Eintrittsdruck pₑ' : 'Statischer Saugstutzendruck pₛ';
  const vapourOrigin = data.medium === 'water' ? `KSB, S. ${waterSaturationSource.page}, Tabelle ${waterSaturationSource.table}` : 'Aus Anlagenberechnung';
  return <CalculationTemplate resultsBelowInputs visual={<SuctionSketch input={input} kind={kind} flow={flow} result={result} />}
    inputs={<div className="pump-stack">
      {individualSuctionRequired && <p className="field-description">Bei parallelen Pumpen gelten unterschiedliche Saugbedingungen. Gib den Teilstrom und die Saugdaten für die einzelne Pumpe ein.</p>}
      <SelectField label="NPSH-Berechnungsmethode" value={method}
        onChange={(event) => onSettingsChange({ ...settings, method: event.currentTarget.value as NpshInput['method'] })}>
        <option value="inlet">Ausgehend vom Eintrittsbehälter</option><option value="flange">Bekannter Druck am Pumpensaugstutzen</option>
      </SelectField>
      <SelectField label="Betriebspunkt" value={settings.source ?? 'auto'} onChange={(event) => selectSource(event.currentTarget.value as PointSource | 'auto')}>
        <option value="auto">Automatisch · {sourceLabels[data.automaticSource]}</option>
        {(Object.keys(sourceLabels) as PointSource[]).map((key) => {
          const known = key === 'manual' || sources[key] || (key === 'soll' && finite(project.flow));
          return <option key={key} value={key} disabled={!known && key !== settings.source}>{sourceLabels[key]}</option>;
        })}
      </SelectField>
      {field('flow', 'Volumenstrom Q', units.flow, sourceLabels[source])}
      {field('density', 'Dichte ρ', units.density)}
      <div className="npsh-field" data-linked={mediumLinked || undefined} data-linkable={mediumKnown || undefined}>
        <SelectField label="Fördermedium" value={data.medium} description={mediumLinked ? 'Aus Anlagenberechnung · ' + project.fluid.name
          : settings.medium ? 'Manuelle Eingabe' : undefined}
          onChange={(event) => onSettingsChange({ ...settings, medium: event.currentTarget.value as NpshSettings['medium'] })}>
          <option value="water">Reines Wasser</option><option value="other">Anderes Medium oder Gemisch</option>
        </SelectField>
        {mediumKnown && <LinkControl label="Fördermedium automatisch übernehmen" linked={mediumLinked}
          restore={() => onSettingsChange({ ...settings, medium: undefined })} />}
      </div>
      {data.medium === 'water' && field('temperature', 'Wassertemperatur', units.temperature)}
      {field('vapour', 'Dampfdruck pD, absolut', pressureUnits('absolute'), vapourOrigin,
        data.medium === 'water' && !finite(fallback.vapour) ? 'KSB-Tabelle für 0 bis 374,2 °C. Bei fehlendem Tabellenwert den Dampfdruck eingeben.' : undefined)}
      {fromInlet && <SelectField label="Eintrittsart" value={kind}
        onChange={(event) => onSettingsChange({ ...settings, inletKind: event.currentTarget.value as InletKind })}>
        <option value="open-tank">Offener Behälter</option><option value="closed-tank">Geschlossener Behälter</option><option value="pipe-section">Rohrquerschnitt</option>
      </SelectField>}
      {!data.openTank && <SelectField label="Druckbezug" value={pressureReference}
        onChange={(event) => onSettingsChange({ ...settings, pressureReference: event.currentTarget.value as PressureReference })}>
        <option value="absolute">Absolutdruck</option><option value="gauge">Relativdruck</option>
      </SelectField>}
      {pressureReference === 'gauge' && field('atmosphere', 'Absoluter Atmosphärendruck', pressureUnits('absolute'))}
      {field(pressureKey, pressureName, pressureUnits(pressureReference))}
      {fromInlet && kind === 'pipe-section' && field('area', 'Eintrittsquerschnitt Aₑ (optional)', units.area)}
      {field(velocityKey, fromInlet ? 'Eintrittsgeschwindigkeit vₑ' : 'Geschwindigkeit am Saugstutzen vₛ', units.velocity,
        fromInlet && kind !== 'pipe-section' ? 'Geschwindigkeit an der Behälteroberfläche' : 'Aus Volumenstrom und Querschnitt')}
      {fromInlet && <>
        {field('heightDifference', 'Geodätische Zulauf-/Saughöhe zₑ − zₛ', units.length, 'Aus Anlagenberechnung', 'Zulauf positiv, Saughöhe negativ')}
        {(!data.lumped && (finite(fallback.pipeLoss) || data.overridden('pipeLoss') || data.overridden('fittingLoss'))) && <div className="npsh-loss-fields">
          {field('pipeLoss', 'Rohrreibung · Saugseite', units.length)}
          {field('fittingLoss', 'Armaturen und Formstücke · Saugseite', units.length)}
        </div>}
        {field('loss', 'Gesamte saugseitige Verlusthöhe', units.length, data.lumped ? 'Aus pauschalem Saugverlustmodell' : 'Summe der Saugverluste')}
      </>}
      {field('required', 'NPSH erforderlich (optional)', units.length, 'Aus Pumpenkennlinie')}
      <div className="pump-actions"><Button variant="secondary" onClick={() => onSettingsChange(restoreNpshLinks(context, settings))}>
        Alle Werte aus Anlagenberechnung übernehmen
      </Button></div>
      <details className="pump-disclosure"><summary>NPSH₃ · 3 % Förderhöhenabfall</summary>
        <div className="pump-stack">
          <p className="field-description">Herstellerwert bei 3 % Förderhöhenabfall der ersten Stufe durch Kavitation.</p>
          {field('npsh3', 'NPSH₃ laut Hersteller', units.length)}
        </div>
      </details>
    </div>}
    formulas={<PumpFormulas ids={[fromInlet ? 'npsh-inlet' : 'npsh-flange', 'npsh-comparison',
      ...(fromInlet ? ['npsh-height'] : []), ...(input.referenceOffset ? ['npsh-reference'] : []), ...(npsh3 !== undefined ? ['npsh-3'] : [])]} />}
    results={<div className="pump-stack npsh-results">
      <PumpValues state={values ? values.available >= 0 ? 'valid' : 'invalid' : 'pending'} values={[
        ['NPSH vorhanden', values?.available, 'm', true],
        ['NPSH erforderlich', input.required, 'm'],
      ]} />
      <PumpValues state={result.state} values={[
        ['NPSH-Differenz', values?.margin, 'm', true],
        ...(fromInlet ? [['Maximale theoretische Saugstutzenhöhe', values?.maxHeight, 'm'] as const] : []),
        ...(npsh3 !== undefined ? [['Differenz zu NPSH₃', margin3, 'm'] as const] : []),
      ]} />
      {values?.maxHeight !== undefined && <p className="field-description">Grenzwert bei unveränderten Saugverlusten. Bei geänderter Leitungsführung werden die Saugabschnitte neu ausgewertet.</p>}
      {margin3 !== undefined && margin3 <= 0 && <CalculationStatus state="invalid">NPSH vorhanden erreicht oder unterschreitet den eingegebenen NPSH₃-Wert.</CalculationStatus>}
      {npsh3 !== undefined && (!finite(npsh3) || npsh3 < 0) && <CalculationStatus state="invalid">NPSH₃ muss endlich und nichtnegativ sein.</CalculationStatus>}
    </div>}
    status={<CalculationStatus state={result.state}>{result.message} {values?.margin !== undefined && values.margin > 0
      ? 'Die positive Differenz bestätigt die rechnerische Vergleichsbedingung. Kavitation kann trotzdem auftreten.' : ''}</CalculationStatus>}
    trace={values && <div className="pump-stack">
      <CalculationStep formula={fromInlet ? 'NPSH_S = (pₑ − p_d)/(ρ·g) + vₑ²/(2·g) + (zₑ − zₛ) − ΣHᵥ,S' : 'NPSH_S = (pₛ − p_d)/(ρ·g) + vₛ²/(2·g)'}
        substituted={[
          { text: '(' + fmt(values.absolute) + ' Pa − ' + fmt(input.vapour!) + ' Pa)/(' + fmt(density!) + ' kg/m³ · ' + gravity + ' m/s²)' },
          { text: '+' }, { text: '(' + fmt(input.velocity!) + ' m/s)²/(2·' + gravity + ' m/s²)' },
          ...(fromInlet ? [{ text: '+' }, { text: fmt(values.heightDifference) + ' m' }, { text: '−' }, { text: fmt(values.loss) + ' m' }] : []),
        ]} result={fmt(values.availableAtFlange) + ' m'} state={result.state} />
      {values.referenceOffset !== 0 && <CalculationStep formula="NPSH_ref = NPSH_S + Δz_ref"
        substituted={fmt(values.availableAtFlange) + ' m + (' + fmt(values.referenceOffset) + ' m)'}
        result={fmt(values.available) + ' m'} state={result.state} />}
      {pressureReference === 'gauge' && <CalculationStep formula="p_abs = p_rel + p_atm"
        substituted={fmt(input.pressure!) + ' Pa + ' + fmt(input.atmosphere!) + ' Pa'}
        result={fmt(values.absolute) + ' Pa'} state={result.state} />}
      {values.margin !== undefined && <CalculationStep formula="ΔNPSH = NPSH_A − NPSH_R" substituted={fmt(values.available) + ' m − ' + fmt(values.required!) + ' m'}
        result={fmt(values.margin) + ' m'} state={result.state} />}
      {values.maxHeight !== undefined && <CalculationStep formula="zₛ,max = zₑ + H_p + H_vel − ΣHᵥ,S + Δz_ref − NPSH_R"
        substituted={fmt(input.inletHeight!) + ' m + ' + fmt(values.pressureHead) + ' m + ' + fmt(values.velocityHead)
          + ' m − ' + fmt(values.loss) + ' m + (' + fmt(values.referenceOffset) + ' m) − ' + fmt(values.required!) + ' m'}
        result={fmt(values.maxHeight) + ' m'} state="pending" />}
    </div>}
    diagrams={<NpshDiagram samples={samples} selectedFlow={flow} available={values?.available} required={input.required} margin={values?.margin}
      manualRequired={fallback.required === undefined || data.overridden('required')} range={[plotMin, plotMax]} method={method} />}
  />;
}
