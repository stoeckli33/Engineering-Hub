import { useState } from 'react';
import { DataTable } from '../../components/ToolContent';
import { FlowArrow, FittingShape, PumpSymbol, TankSymbol } from './HydraulicSymbols';
import { HydraulicPlot } from './HydraulicPlot';
import { headContributions, pressureStations, relativeHeights } from './hydraulicVisualData';
import { absolutePressure, type FittingResult, type PipeResult, type SystemResult } from './hydraulics';
import type { Boundary, HydraulicProject, LossElement, PipeSegment } from './model';
import { finite } from './specialHydraulics';
import { TechnicalLabels, TechnicalVisual } from './TechnicalVisual';
import { formatNumber as fmt } from './units';

function BoundaryShape({ boundary, x, y, outlet }: { boundary: Boundary; x: number; y: number; outlet?: boolean }) {
  if (boundary.kind.endsWith('tank')) return <TankSymbol x={x} y={y} closed={boundary.kind === 'closed-tank'} right={outlet} />;
  if (boundary.kind === 'free-jet') return <FlowArrow x={x - 28} y={y} />;
  return <path d={'M' + (x - 13) + ' ' + y + 'h26m-13-10v20'} />;
}

export function InstallationVisual({ project, result }: { project: HydraulicProject; result?: SystemResult }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const loop = project.layout === 'closed-loop';
  const inlet = loop ? project.loopReference ? project.loopBoundary : undefined : project.inlet;
  const outlet = loop ? inlet : project.outlet;
  const inletHeight = inlet?.elevation;
  const outletHeight = outlet?.elevation;
  const heights = [inletHeight, project.pumpElevation, outletHeight];
  const [e, s, a] = relativeHeights(heights, 39, 103);
  const knownPath = heights.every(finite);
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
    ['zₑ', inletHeight, 'm'], ['zₐ', outletHeight, 'm'], ['zₛ', project.pumpElevation, 'm'],
    ['Δz', finite(inletHeight) && finite(outletHeight) ? outletHeight - inletHeight : undefined, 'm'],
    ['pₑ absolut', pressure(inlet, result?.inlet?.absolutePressure, 'inlet-pressure'), 'kPa'],
    ['pₐ absolut', pressure(outlet, result?.outlet?.absolutePressure, 'outlet-pressure'), 'kPa'],
    ['Saugverluste', side('suction'), 'm'], ['Druckseitige Verluste', side('discharge'), 'm'], ['Hₐ', result?.head, 'm'],
  ] as const;
  return <TechnicalVisual id="installation">
    <svg className="technical-svg installation-svg" viewBox="0 0 550 172" role="img" aria-label={loop ? 'Schema des geschlossenen Kreislaufs' : 'Anlagenschema mit Eintritt, Pumpe und Austritt'}>
      {!loop && <BoundaryShape boundary={project.inlet} x={48} y={e} />}
      <PumpSymbol x={275} y={s} />
      {!loop && <BoundaryShape boundary={project.outlet} x={502} y={a} outlet />}
      {loop && <path d="M258 81h-137v-50h309v50H292" transform={'translate(0 ' + (s - 81) + ')'} />}
      {!loop && <>
        <path className={knownPath ? undefined : 'tech-unknown'} d={'M82 ' + (project.inlet.kind.endsWith('tank') ? e + 12 : e) + 'L258 ' + s + 'M292 ' + s + 'L468 ' + (project.outlet.kind.endsWith('tank') ? a + 12 : a)} />
        <FlowArrow x={117} y={148} /><FlowArrow x={403} y={148} />
      </>}
      {loop && <FlowArrow x={340} y={148} />}
      <text x="48" y="158" textAnchor="middle">{loop ? 'Kreislauf' : 'Eintritt'}</text>
      <text x="275" y="158" textAnchor="middle">Pumpe</text>
      {!loop && <text x="502" y="158" textAnchor="middle">Austritt</text>}
    </svg>
    <p className="field-description">Schematisch. Die Symbolhöhen folgen den bekannten Höhenangaben. Gestrichelte Verbindungen zeigen die Reihenfolge bei offenen Höhenangaben.</p>
    <details className="technical-options"><summary>Beschriftungen</summary>
      <div className="pump-actions" aria-label="Beschriftungen des Anlagenschemas">
        {labels.map(([label]) => <label key={label}><input type="checkbox" checked={!hidden.includes(label)}
          onChange={(event) => setHidden(event.currentTarget.checked ? hidden.filter((value) => value !== label) : [...hidden, label])} /> {label}</label>)}
      </div>
    </details>
    <TechnicalLabels values={labels.filter(([label]) => !hidden.includes(label))} />
  </TechnicalVisual>;
}

export function PipeVisual({ pipe, result }: { pipe: PipeSegment; result?: PipeResult }) {
  return <TechnicalVisual id="pipe">
    <svg className="technical-svg" viewBox="0 0 300 66" role="img" aria-label="Rohrabschnitt mit Länge L, Innendurchmesser D und Strömungsrichtung">
      <path d="M32 19h235M32 43h235m-235 8h235m-235-4v8m235-8v8M38 20v22m-3-19 3-3 3 3m-6 16 3 3 3-3" />
      <FlowArrow x={131} y={31} /><text x="47" y="34">D</text><text x="150" y="64" textAnchor="middle">L</text>
    </svg>
    <TechnicalLabels values={[
      ['L', pipe.length, 'm'], ['D', finite(pipe.diameter) ? pipe.diameter * 1000 : undefined, 'mm'],
      ['k', finite(pipe.roughness) ? pipe.roughness * 1000 : undefined, 'mm'], ['v', result?.velocity, 'm/s'],
      ['λ', result?.frictionFactor, '–'], ['ζᵣ', result?.frictionZeta, '–'], ['Hᵥ,R', result?.pipeLossHead, 'm'], ['Hᵥ, gesamt', result?.lossHead, 'm'],
      ['Δpᵥ', result ? result.pressureLoss / 1000 : undefined, 'kPa'],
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
