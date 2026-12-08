import { useMemo, useState } from 'react';
import { effectivePipeElevationChange, resolveGeodeticElevation } from '../../hydraulics/elevation';
import { effectivePipeDiameter, effectivePipeRoughness } from '../../hydraulics/pipeReferenceValues';
import { DataTable } from '../../components/ToolContent';
import { FlowArrow, FittingShape, PumpSymbol, TankSymbol } from './HydraulicSymbols';
import { HydraulicPlot } from './HydraulicPlot';
import { headContributions, pressureStations, relativeHeights } from './hydraulicVisualData';
import { absolutePressure, type FittingResult, type PipeResult, type SystemResult } from './hydraulics';
import type { Boundary, HydraulicProject, LossElement, PipeSegment } from './model';
import { installationMode, installationModes } from './installationMode';
import { finite } from './specialHydraulics';
import { TechnicalLabels, TechnicalVisual } from './TechnicalVisual';
import { formatNumber as fmt } from './units';

export function CalculationTargetSketch({ target }: Pick<HydraulicProject, 'target'>) {
  const head = target === 'head';
  const label = head ? 'Erforderliche Förderhöhe Hₐ' : target === 'loss' ? 'Druckverlust Δpᵥ'
    : target === 'inlet-pressure' ? 'Statischer Eintrittsdruck pₑ' : 'Statischer Austrittsdruck pₐ';
  return <svg className="technical-svg pump-goal-sketch" viewBox="0 0 270 90" role="img" aria-label={label}>
    {head ? <>
      <path d="M28 65h68m34 0h60V28h43" />
      <PumpSymbol x={113} y={65} /><FlowArrow x={40} y={65} />
      <path className="tech-flow" d="M240 65V28m-4 5 4-5 4 5m-8 27 4 5 4-5" />
      <text x="215" y="53">Hₐ</text>
    </> : <>
      <path d="M29 54h211m-169 0V33m131 21V33" />
      <g transform="translate(113 37) scale(1.8)"><FittingShape kind="gate" /></g>
      <FlowArrow x={37} y={67} /><FlowArrow x={209} y={67} />
      <text x="60" y="29">{target === 'inlet-pressure' ? 'pₑ ?' : 'pₑ'}</text>
      <text x="190" y="29">{target === 'outlet-pressure' ? 'pₐ ?' : 'pₐ'}</text>
      {target === 'loss' && <text x="118" y="23">Δpᵥ</text>}
    </>}
  </svg>;
}

function BoundaryShape({ boundary, x, y, outlet }: { boundary: Boundary; x: number; y: number; outlet?: boolean }) {
  if (boundary.kind.endsWith('tank')) return <TankSymbol x={x} y={y} closed={boundary.kind === 'closed-tank'} right={outlet} />;
  if (boundary.kind === 'free-jet') return <FlowArrow x={x - 28} y={y} />;
  return <path d={'M' + (x - 13) + ' ' + y + 'h26m-13-10v20'} />;
}

export function InstallationContextSketch({ project }: { project: HydraulicProject }) {
  const mode = installationMode(project);
  const loop = mode === 'closed-loop';
  return <svg className="technical-svg pump-context-sketch" viewBox="0 0 346 106" role="img" aria-label={installationModes[mode]}>
    {loop ? <>
      <path d="M154 71H77V30H268V71H188" />
      <FlowArrow x={211} y={71} /><g transform="translate(167 30) rotate(180)"><FlowArrow /></g>
      <text x="171" y="21" textAnchor="middle">Umlauf</text>
    </> : <>
      <BoundaryShape boundary={project.inlet} x={44} y={59} />
      <BoundaryShape boundary={project.outlet} x={301} y={43} outlet />
      <path d="M78 71H154M188 71H235V55H267" />
      <FlowArrow x={92} y={71} /><FlowArrow x={200} y={71} />
      <text x="44" y="25" textAnchor="middle">{project.inlet.kind === 'open-tank' ? 'pₐₜₘ' : 'pₑ'}</text>
      <text x="301" y="16" textAnchor="middle">{project.outlet.kind === 'open-tank' || project.outlet.kind === 'free-jet' ? 'pₐₜₘ' : 'pₐ'}</text>
      <text x="44" y="100" textAnchor="middle">Eintritt</text>
      <text x="301" y="100" textAnchor="middle">Austritt</text>
    </>}
    <PumpSymbol x={171} y={71} />
  </svg>;
}

interface RoutePoint {
  x: number;
  y: number;
  known: boolean;
}

interface RouteSection {
  pipe: PipeSegment;
  number: number;
  startElevation?: number;
  endElevation?: number;
}

function pipeRoute(sections: readonly RouteSection[], start: RoutePoint, end: RoutePoint, elevations: readonly number[]) {
  const width = (end.x - start.x) / Math.max(1, sections.length);
  const landmarks = [start, ...sections.flatMap(({ startElevation, endElevation, number }, index) => {
    const x = start.x + index * width;
    const offset = (number - 1) * 2;
    const points: RoutePoint[] = [];
    if (finite(startElevation)) points.push({ x: x + width * 0.15, y: elevations[offset], known: true });
    if (finite(endElevation)) points.push({ x: x + width * 0.85, y: elevations[offset + 1], known: true });
    return points;
  }), end];
  const legs = landmarks.slice(1).map((to, index) => {
    const from = landmarks[index];
    return { from, to, turn: from.x + (to.x - from.x) * 0.45 };
  });
  const at = (x: number) => {
    const leg = legs.find(({ to }) => x <= to.x) ?? legs[legs.length - 1];
    return x < leg.turn ? leg.from.y : leg.to.y;
  };
  const markers = sections.map(({ pipe, number }, index) => {
    const x = start.x + width * (index + 0.5);
    const fittings = pipe.enabled ? pipe.fittings.filter((item) => item.enabled) : [];
    const symbols = fittings.slice(0, Math.floor(width / 18));
    return { pipe, number, x, y: at(x), fittings, symbols, numbered: width >= 22 };
  });
  return { legs, at, markers };
}

function boundaryPort(boundary: Boundary, y: number, known: boolean, outlet = false): RoutePoint {
  const center = outlet ? 502 : 48;
  if (boundary.kind === 'free-jet') return { x: center - (outlet ? 28 : 4), y, known };

  const tank = boundary.kind.endsWith('tank');
  const offset = tank ? 34 : 13;
  return { x: center + (outlet ? -offset : offset), y: y + (tank ? 12 : 0), known };
}

export function InstallationVisual({ project, result, permanent = false }: {
  project: HydraulicProject; result?: SystemResult; permanent?: boolean;
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  const geometry = useMemo(() => resolveGeodeticElevation(project), [project]);
  const mode = installationMode(project);
  const loop = mode === 'closed-loop';
  const inlet = loop ? project.loopReference ? project.loopBoundary : undefined : project.inlet;
  const outlet = loop ? inlet : project.outlet;
  const inletHeight = loop ? inlet?.elevation : result?.inlet?.elevation ?? geometry.inletElevation;
  const outletHeight = loop ? outlet?.elevation : result?.outlet?.elevation ?? geometry.outletElevation;
  const pumpHeight = geometry.suctionFlangeElevation;
  const sections = project.pipes.map((pipe, index) => {
    const elevations = geometry.pipeElevations.get(pipe.id);
    return { pipe, number: index + 1, startElevation: elevations?.start, endElevation: elevations?.end };
  });
  const heights = [inletHeight, pumpHeight, outletHeight, ...sections.flatMap(({ startElevation, endElevation }) => [startElevation, endElevation])];
  const [e, s, a, ...sectionHeights] = relativeHeights(heights, 39, 103);
  const start = loop ? { x: 108, y: finite(inletHeight) ? e : s, known: true } : boundaryPort(project.inlet, e, finite(inletHeight));
  const end = loop ? { x: 442, y: start.y, known: true } : boundaryPort(project.outlet, a, finite(outletHeight), true);
  const pumpPort = { y: s, known: loop || finite(pumpHeight) };
  const routes = [
    pipeRoute(sections.filter(({ pipe }) => pipe.side === 'suction'), start, { x: 258, ...pumpPort }, sectionHeights),
    pipeRoute(sections.filter(({ pipe }) => pipe.side !== 'suction'), { x: 292, ...pumpPort }, end, sectionHeights),
  ];
  const losses = result ? headContributions(project, result) : [];
  const side = (series: string) => losses.length && result?.modelledLossHead !== undefined && project.resistance.mode === 'sections'
    ? losses.filter((item) => item.series === series).reduce((sum, item) => sum + item.value, 0) : undefined;
  const atmosphere = project.fluid.atmosphericPressure;
  function pressure(boundary: Boundary | undefined, computed: number | undefined, target: HydraulicProject['target']) {
    if (finite(computed)) return computed / 1000;
    if (!boundary || project.target === target) return undefined;
    if (boundary.kind === 'open-tank' || boundary.kind === 'free-jet') return finite(atmosphere) && atmosphere > 0 ? atmosphere / 1000 : undefined;
    if (!finite(boundary.pressure) || (boundary.pressureReference === 'gauge' && (!finite(atmosphere) || atmosphere <= 0))) return undefined;
    const absolute = absolutePressure(boundary.pressure, boundary.pressureReference, atmosphere ?? 0);
    return absolute >= 0 ? absolute / 1000 : undefined;
  }
  const labels = [
    ['Q', finite(project.flow) ? project.flow * 3600 : undefined, 'm³/h'],
    ['zₑ', inletHeight, 'm'], ['zₐ', outletHeight, 'm'], ['zₛ', pumpHeight, 'm'],
    ['Δz', result?.geodeticHead ?? geometry.head, 'm'],
    ['pₑ absolut', pressure(inlet, result?.inlet?.absolutePressure, 'inlet-pressure'), 'kPa'],
    ['pₐ absolut', pressure(outlet, result?.outlet?.absolutePressure, 'outlet-pressure'), 'kPa'],
    ['Saugverluste', side('suction'), 'm'], ['Druckseitige Verluste', side('discharge'), 'm'], ['Hₐ', result?.head, 'm'],
  ] as const;
  return <TechnicalVisual id="installation" permanent={permanent}>
    <svg className="technical-svg installation-svg" viewBox="0 0 550 172" role="img" aria-label={installationModes[mode]} data-installation-mode={mode}>
      {!loop && <BoundaryShape boundary={project.inlet} x={48} y={e} />}
      <PumpSymbol x={275} y={s} />
      {!loop && <BoundaryShape boundary={project.outlet} x={502} y={a} outlet />}
      {loop && <>
        <path data-pipe-route="return" d={`M${start.x} ${start.y}V20H${end.x}V${end.y}`} />
        <g transform="translate(287 20) rotate(180)"><FlowArrow /></g>
      </>}
      {!loop && <><FlowArrow x={117} y={148} /><FlowArrow x={403} y={148} /></>}
      {loop && <FlowArrow x={340} y={148} />}
      {routes.map(({ legs, markers, at }, routeIndex) => <g key={routeIndex} data-schematic-side={routeIndex === 0 ? 'suction' : 'discharge'}>
        {legs.map(({ from, to, turn }) => <path key={from.x} data-pipe-route="section" className={from.known && to.known ? undefined : 'tech-unknown'}
          d={`M${from.x} ${from.y}H${turn}V${to.y}H${to.x}`} />)}
        {markers.map(({ pipe, number, symbols, fittings, x, y, numbered }) => <g key={pipe.id} data-schematic-pipe={pipe.id} transform={`translate(${x} ${y})`}>
          <title>{[pipe.name, ...fittings.map(({ name }) => name)].join(' · ')}</title>
          {symbols.length ? symbols.map((fitting, index) => {
            const offset = (index - (symbols.length - 1) / 2) * 18;
            return <g key={fitting.id} data-schematic-fitting={fitting.id} transform={`translate(${offset} ${at(x + offset) - y})`}>
              <title>{fitting.name}</title>
              <rect className="pipe-fitting-surface" x="-8.4" y="-6" width="16.8" height="12" rx="1" />
              <g transform="translate(-8.4 -4.8) scale(.6)"><FittingShape kind={fitting.kind} /></g>
            </g>;
          }) : <path className={pipe.enabled ? 'tech-flow' : 'tech-unknown'} d="M-2-4v8m4-8v8" />}
          {numbered && <text x="0" y="-11" textAnchor="middle">{number}{fittings.length > symbols.length && ' +' + (fittings.length - symbols.length)}</text>}
        </g>)}
      </g>)}
      <text x="48" y="158" textAnchor="middle">{loop ? 'Kreislauf' : 'Eintritt'}</text>
      <text x="275" y="158" textAnchor="middle">Pumpe</text>
      {!loop && <text x="502" y="158" textAnchor="middle">Austritt</text>}
    </svg>
    <p className="field-description">Die Stufen zeigen Höhenunterschiede schematisch. Gestrichelte Leitungen kennzeichnen offene Höhenangaben.</p>
    <details className="technical-options"><summary>Beschriftungen</summary>
      <div className="pump-actions" aria-label="Beschriftungen des Anlagenschemas">
        {labels.map(([label]) => <label key={label}><input type="checkbox" checked={!hidden.includes(label)}
          onChange={(event) => setHidden(event.currentTarget.checked ? hidden.filter((value) => value !== label) : [...hidden, label])} /> {label}</label>)}
      </div>
    </details>
    <TechnicalLabels values={labels.filter(([label]) => !hidden.includes(label))} />
  </TechnicalVisual>;
}

export function PipeSectionSketch() {
  return <svg className="technical-svg pump-goal-sketch" viewBox="0 0 300 66" role="img" aria-label="Rohrabschnitt mit Länge L, Innendurchmesser D und Strömungsrichtung">
      <path d="M32 19h235M32 43h235m-235 8h235m-235-4v8m235-8v8M38 20v22m-3-19 3-3 3 3m-6 16 3 3 3-3" />
      <FlowArrow x={131} y={31} /><text x="47" y="34">D</text><text x="150" y="64" textAnchor="middle">L</text>
  </svg>;
}

export function PipeVisual({ pipe, result }: { pipe: PipeSegment; result?: PipeResult }) {
  const elevationChange = effectivePipeElevationChange(pipe);
  const diameter = effectivePipeDiameter(pipe);
  const roughness = effectivePipeRoughness(pipe);
  const fittings = pipe.fittings.filter(({ enabled, count }) => enabled && count !== 0);
  const drawnFittings = fittings.slice(0, 6);
  const rise = !finite(elevationChange) || elevationChange === 0 ? 0 : Math.sign(elevationChange) * 21;
  return <TechnicalVisual id="pipe" permanent>
    <svg className="technical-svg" viewBox="0 0 300 105" role="img"
      aria-label="Rohrabschnitt mit Länge L, Innendurchmesser Dᵢ, Höhendifferenz ΔH und Strömungsrichtung">
      <path d={`M32 38H72L208 ${38 - rise}H266M32 58H72L208 ${58 - rise}H266`} />
      <path d="M32 86h234m-234-4v8m234-8v8M41 39v18m-3-15 3-3 3 3m-6 12 3 3 3-3" />
      <FlowArrow x={215} y={48 - rise} />
      {rise !== 0 && <><path className="tech-flow" d={`M275 48v${-rise}m-4 0h8m-8 ${rise}h8`} /><text x="288" y={38 - rise / 2} textAnchor="end">ΔH</text></>}
      <text x="49" y="53">Dᵢ</text><text x="150" y="101" textAnchor="middle">L</text>
      {drawnFittings.map((fitting, index) => {
        const fraction = (index + 1) / (drawnFittings.length + 1);
        return <g key={fitting.id} transform={`translate(${72 + 136 * fraction - 9} ${41 - rise * fraction}) scale(.65)`}>
          <title>{`${fitting.count ?? '–'} × ${fitting.name}`}</title>
          <rect className="pipe-fitting-surface" width="28" height="16" rx="1" />
          <FittingShape kind={fitting.kind} />
        </g>;
      })}
      {fittings.length > drawnFittings.length && <text x="252" y={72 - rise}>+{fittings.length - drawnFittings.length}</text>}
    </svg>
    <TechnicalLabels values={[
      ['L', pipe.length, 'm'], ['Dᵢ', finite(diameter) ? diameter * 1000 : undefined, 'mm'],
      ['ΔH', elevationChange, 'm'], ['k', finite(roughness) ? roughness * 1e6 : undefined, 'µm'], ['v', result?.velocity, 'm/s'],
    ]} />
  </TechnicalVisual>;
}

export function FittingVisual({ fitting, result }: { fitting: LossElement; result?: FittingResult }) {
  return <TechnicalVisual id="fitting">
    <svg className="technical-svg" viewBox="0 0 300 68" role="img" aria-label={fitting.name + ' mit Bezugsquerschnitt A und Strömungsrichtung'}>
      <path d="M19 30h89m84 0h89M80 17v26" />
      <g transform="translate(108 6) scale(3)"><FittingShape kind={fitting.kind} /></g>
      <FlowArrow x={28} y={30} /><text x="80" y="58" textAnchor="middle">Aᵢ</text>
    </svg>
    <p className="field-description">Die Bezugsgeschwindigkeit gilt im gewählten Bezugsquerschnitt des Einbaus.</p>
    <TechnicalLabels values={[
      ['Aᵢ', result?.referenceArea, 'm²'], ['Dᵢ', result?.referenceDiameter === undefined ? undefined : result.referenceDiameter * 1000, 'mm'],
      ['vᵢ', result?.velocity, 'm/s'], ['ζᵢ', result?.zeta, '–'], ['Hᵥ,ᵢ', result?.lossHead, 'm'],
      ['Δpᵥ,ᵢ', result ? result.pressureLoss / 1000 : undefined, 'kPa'],
    ]} />
  </TechnicalVisual>;
}

export function HeadWaterfall({ project, result }: { project: HydraulicProject; result: SystemResult }) {
  const steps = headContributions(project, result);
  const lo = Math.min(0, ...steps.flatMap(({ start, end }) => [start, end]));
  const hi = Math.max(0, ...steps.flatMap(({ start, end }) => [start, end]));
  const range = hi - lo;
  if (!finite(range)) return null;
  const y = (value: number) => 153 - (value - lo) / (range || 1) * 124;
  const spacing = 510 / steps.length;
  return <TechnicalVisual id="waterfall">
    <svg className="hydraulic-plot waterfall" viewBox="0 0 570 185" role="img" aria-label="Wasserfalldiagramm für die Förderhöhe in Metern">
      <line x1="27" x2="552" y1={y(0)} y2={y(0)} />
      {steps.map(({ label, start, end, value, series }, index) => {
        const x = 34 + index * spacing;
        const width = spacing * 0.62;
        return <g key={label} data-series={series}>
          {index < steps.length - 2 && <line x1={x + width} x2={x + spacing} y1={y(end)} y2={y(end)} />}
          <rect x={x} y={Math.min(y(start), y(end))} width={width} height={Math.max(1, Math.abs(y(end) - y(start)))}>
            <title>{label + ' · ' + fmt(value) + ' m'}</title>
          </rect>
          <text x={x + width / 2} y="174" textAnchor="middle">{index + 1}</text>
        </g>;
      })}
    </svg>
    <TechnicalLabels values={steps.map(({ label, value }, index) => [(index + 1) + '. ' + label, value, 'm'])} />
  </TechnicalVisual>;
}

export function PressureProfile({ project, result }: { project: HydraulicProject; result?: SystemResult }) {
  const stations = pressureStations(project, result);
  if (!stations.length) return <p className="field-description">Für den Druckverlauf fehlen bekannte Bilanzdrücke und Höhen. Im geschlossenen Kreislauf kann der gemeinsame Bezug unter «Pumpenaufstellung» ergänzt werden.</p>;
  const lines = [
    ['staticHead', 'Geodätische Höhe z', 'elevation'], ['discharge', 'Statische Druckhöhe p/(ρg)', 'pressureHead'],
    ['pump', 'Hydraulische Druckhöhe z + p/(ρg)', 'hydraulicHead'], ['head', 'Totalenergiehöhe', 'total'],
  ] as const;
  return <TechnicalVisual id="profile">
    <p className="field-description">Die Stationen folgen der Modellreihenfolge. Linien verbinden bekannte Zustände. Die Abschnittstabelle trennt Rohrreibung und Einbauten. Positionen innerhalb eines Abschnitts sind offen.</p>
    <HydraulicPlot title="Druck- und Energiehöhenverlauf" xLabel="Modellstation" yLabel="Höhe [m]"
      stations={stations.flatMap(({ short }, x) => stations.length <= 12 || x % Math.ceil(stations.length / 10) === 0 || x === stations.length - 1 ? [{ x, label: short }] : [])}
      series={lines.map(([key, title, field]) => ({ key, title,
        points: stations.map((item, x) => ({ x, y: item[field], label: item.label + ' · ' + title })) }))} />
    <DataTable caption="Bekannte Zustände und Verluste je Abschnitt">
      <thead><tr><th scope="col">Station</th><th scope="col">z [m]</th><th scope="col">p/(ρg) [m]</th><th scope="col">v²/(2g) [m]</th><th scope="col">hₜₒₜ [m]</th><th scope="col">Rohrreibung [m]</th><th scope="col">Einbauten [m]</th></tr></thead>
      <tbody>{stations.map((item) => <tr key={item.short}><th scope="row">{item.short + ' · ' + item.label}</th>
        {[item.elevation, item.pressureHead, item.velocityHead, item.total, item.friction, item.fittings]
          .map((value, index) => <td key={index}>{finite(value) ? fmt(value) : '–'}</td>)}</tr>)}</tbody>
    </DataTable>
  </TechnicalVisual>;
}
