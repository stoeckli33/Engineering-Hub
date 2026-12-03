import { useId, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { SelectField } from '../../components/FormFields';
import { ChartPanel, DataTable } from '../../components/ToolContent';
import { curveSeries, curveValues, defaultCurveRange, hasFixedLoss, sampleCurve, type CurveKey } from './curve';
import type { HydraulicProject } from './model';
import { solveParallel, type ParallelBranch } from './parallel';
import type { PumpPoint } from './pumpCharacteristics';
import { QuantityField } from './QuantityField';
import { formatNumber as fmt, fromSI, units } from './units';

const keys = Object.keys(curveSeries) as CurveKey[];
const bounds = { left: 80, right: 740, top: 20, bottom: 325 };
const defaults = ['head', 'staticHead', 'dynamicHead'] as CurveKey[];

export interface PumpCurve {
  id: 'pump' | 'adjusted-pump' | 'affinity';
  title: string;
  points: readonly PumpPoint[];
  intersections?: readonly PumpPoint[];
  measurements?: readonly PumpPoint[];
}

export function SystemChart({ project, parallel, pumps = [], title = 'Anlagenkennlinie · H/Q-Diagramm' }: {
  project: HydraulicProject; parallel?: readonly ParallelBranch[]; pumps?: readonly PumpCurve[]; title?: string;
}) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [flowUnit, setFlowUnit] = useState(0);
  const [hidden, setHidden] = useState<CurveKey[]>(keys.filter((key) => !defaults.includes(key)));
  const [showCurrent, setShowCurrent] = useState(true);
  const [ranges, setRanges] = useState<{ from?: number; to?: number; low?: number; high?: number }>({});
  const [cursor, setCursor] = useState<number>();
  const [autoFrom, autoTo] = defaultCurveRange(project);
  const pumpPoints = pumps.flatMap(({ points, measurements }) => measurements ? [...points, ...measurements] : points);
  const from = ranges.from ?? pumpPoints.reduce((lowest, point) => Math.min(lowest, point.flow), autoFrom);
  const to = ranges.to ?? pumpPoints.reduce((highest, point) => Math.max(highest, point.flow), autoTo);
  const samples = useMemo((): ReturnType<typeof sampleCurve> => {
    if (!parallel) return sampleCurve(project, from, to);
    if (![from, to].every(Number.isFinite) || from < 0 || to <= from) return [];
    const staticHead = solveParallel(project, parallel, { flow: 0 }).result?.head;
    if (staticHead === undefined) return [];
    return Array.from({ length: 41 }, (_, index) => {
      const flow = from + (to - from) * index / 40;
      const result = solveParallel(project, parallel, { flow }).result;
      return { flow, values: result && { head: result.head, staticHead, dynamicHead: result.head - staticHead,
        pipe: undefined, fittings: undefined, suction: undefined, discharge: undefined } };
    });
  }, [project, parallel, from, to]);
  const available = keys.filter((key) => samples.some(({ values }) => values?.[key] !== undefined));
  const visible = available.filter((key) => !hidden.includes(key));
  const shownHeads = [...samples.flatMap(({ values }) => visible.flatMap((key) => values?.[key] ?? [])), ...pumpPoints.map(({ head }) => head)];
  const [small, large] = shownHeads.length ? [Math.min(...shownHeads), Math.max(...shownHeads)] : [0, 1];
  const margin = (large - small) * 0.06 || Math.max(0.5, Math.abs(small) * 0.06);
  const low = ranges.low ?? small - margin;
  const high = ranges.high ?? large + margin;
  const validRange = [from, to, low, high].every(Number.isFinite) && from >= 0 && to > from && high > low;
  const unit = units.flow[flowUnit];
  const marker = project.flow !== undefined && project.flow >= from && project.flow <= to && !hasFixedLoss(project)
    ? parallel ? solveParallel(project, parallel, { flow: project.flow }).result?.head : curveValues(project, project.flow)?.head : undefined;
  const selected = cursor === undefined ? undefined : samples[Math.min(cursor, samples.length - 1)];

  function download(value: string, name: string, type: string) {
    const url = URL.createObjectURL(new Blob([value], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSvg() {
    if (!svg.current) return;
    const copy = svg.current.cloneNode(true) as SVGSVGElement;
    for (const [index, original] of [...svg.current.querySelectorAll('path,line,text,circle,rect')].entries()) {
      const style = getComputedStyle(original);
      const target = copy.querySelectorAll('path,line,text,circle,rect')[index] as SVGElement;
      target.style.fill = style.fill;
      target.style.stroke = style.stroke;
      target.style.font = style.font;
    }
    download(new XMLSerializer().serializeToString(copy), 'anlagenkennlinie.svg', 'image/svg+xml');
  }

  function exportCsv() {
    const data = [`Q [${unit.label}];${available.map((key) => `${curveSeries[key]} [m]`).join(';')}`,
      ...samples.map(({ flow, values }) => [fromSI(flow, unit), ...available.map((key) => values?.[key] ?? '')].join(';'))];
    download(data.join('\r\n'), 'anlagenkennlinie.csv', 'text/csv;charset=utf-8');
  }

  const x = (q: number) => bounds.left + (q - from) / (to - from) * (bounds.right - bounds.left);
  const y = (h: number) => bounds.bottom - (h - low) / (high - low) * (bounds.bottom - bounds.top);
  if (!parallel && (project.target === 'inlet-pressure' || project.target === 'outlet-pressure')) {
    return <p>Für die Anlagenkennlinie müssen Eintritts- und Austrittsdruck gegeben sein.</p>;
  }
  if (hasFixedLoss(project)) return <p>Direkt vorgegebene Verluste gelten nur am gewählten Anlagenpunkt. Für die Kennlinie wird ein strömungsabhängiges Widerstandsmodell benötigt.</p>;

  return (
    <ChartPanel title={title}>
      <div className="pump-stack">
        <p className="field-description">Die Kästchen blenden Kurven und den Anlagenpunkt ein oder aus. Sie ändern die Berechnung nicht.</p>
        <div className="pump-actions">
          {available.map((key) => <label className="curve-legend" key={key} data-series={key}><input type="checkbox" checked={visible.includes(key)} onChange={() => setHidden(hidden.includes(key) ? hidden.filter((item) => item !== key) : [...hidden, key])} />{curveSeries[key]}</label>)}
          <label className="curve-legend" data-series="point"><input type="checkbox" checked={showCurrent} onChange={(event) => setShowCurrent(event.currentTarget.checked)} />Aktueller Anlagenpunkt</label>
          {pumps.map(({ id, title }) => <span key={id} data-series={id} className="curve-legend">● {title}</span>)}
        </div>
        {!validRange ? <p>Gib gültige Grenzen mit Minimum kleiner als Maximum ein. Leere Felder werden automatisch skaliert.</p> : !available.length ? <p>Im gewählten Bereich sind keine gültigen Kennlinienwerte verfügbar. Prüfe die Eingaben und den Gültigkeitsbereich.</p> : (
          <>
            <svg className="pump-curve" ref={svg} viewBox="0 0 770 370" role="img" aria-label="Förderhöhe über Volumenstrom">
              <rect width="770" height="370" className="curve-background" />
              <defs><clipPath id={id}><rect x={bounds.left} y={bounds.top} width={bounds.right - bounds.left} height={bounds.bottom - bounds.top} /></clipPath></defs>
              {Array.from({ length: 5 }, (_, i) => {
                const q = from + (to - from) * i / 4;
                const h = low + (high - low) * i / 4;
                return <g key={i}><line x1={x(q)} x2={x(q)} y1={bounds.top} y2={bounds.bottom} /><line x1={bounds.left} x2={bounds.right} y1={y(h)} y2={y(h)} />
                  <text x={x(q)} y="345" textAnchor="middle">{fmt(fromSI(q, unit))}</text><text x="72" y={y(h) + 4} textAnchor="end">{fmt(h)}</text></g>;
              })}
              <text x="400" y="365" textAnchor="middle">Q [{unit.label}]</text><text x="18" y="175" textAnchor="middle" transform="rotate(-90 18 175)">H [m]</text>
              <g clipPath={`url(#${id})`}>
                {visible.map((key) => {
                  let started = false;
                  const path = samples.map(({ flow, values }) => {
                    const head = values?.[key];
                    if (head === undefined) { started = false; return ''; }
                    const command = `${started ? 'L' : 'M'} ${x(flow)} ${y(head)}`;
                    started = true;
                    return command;
                  }).join(' ');
                  return <path key={key} data-series={key} d={path} strokeWidth="2.4" strokeDasharray={key === 'staticHead' ? '6 5' : undefined} />;
                })}
                {pumps.map(({ id, title, points, intersections, measurements }) => <g key={id}>
                  <path data-series={id} d={points.map(({ flow, head }, index) => `${index ? 'L' : 'M'} ${x(flow)} ${y(head)}`).join(' ')} strokeWidth="2.4" strokeDasharray={id === 'affinity' ? '2 5' : id === 'adjusted-pump' ? '6 5' : undefined} />
                  {measurements?.map(({ flow, head }) => <circle key={flow} data-series={id} className="curve-measurement" cx={x(flow)} cy={y(head)} r="3.5"><title>{`Eingabepunkt · ${fmt(fromSI(flow, unit))} ${unit.label} · ${fmt(head)} m`}</title></circle>)}
                  {intersections?.map(({ flow, head }) => <circle key={flow} data-series={id} cx={x(flow)} cy={y(head)} r="5"><title>{`${title} · ${fmt(fromSI(flow, unit))} ${unit.label} · ${fmt(head)} m`}</title></circle>)}
                </g>)}
                {showCurrent && marker !== undefined && <circle data-series="point" cx={x(project.flow!)} cy={y(marker)} r="5"><title>{`${fmt(fromSI(project.flow!, unit))} ${unit.label} · ${fmt(marker)} m`}</title></circle>}
                {selected?.values && <line x1={x(selected.flow)} x2={x(selected.flow)} y1={bounds.top} y2={bounds.bottom} className="curve-cursor" />}
                <rect x={bounds.left} y={bounds.top} width={bounds.right - bounds.left} height={bounds.bottom - bounds.top} fill="transparent" onPointerMove={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  if (rect.width) {
                    const flow = from + (to - from) * (event.clientX - rect.left) / rect.width;
                    setCursor(samples.reduce((closest, point, index) => Math.abs(point.flow - flow) < Math.abs(samples[closest].flow - flow) ? index : closest, 0));
                  }
                }} />
              </g>
            </svg>
            {showCurrent && marker !== undefined && <p>Aktueller Anlagenpunkt · {fmt(fromSI(project.flow!, unit))} {unit.label} · {fmt(marker)} m</p>}
            {showCurrent && project.flow !== undefined && (project.flow < from || project.flow > to) && <p>Der aktuelle Anlagenpunkt liegt ausserhalb des angezeigten Volumenstrombereichs.</p>}
            <label>Kurvenpunkt <input type="range" min="0" max={samples.length - 1} value={cursor ?? 0} onChange={(event) => setCursor(Number(event.currentTarget.value))} /></label>
            {selected && <p>{fmt(fromSI(selected.flow, unit))} {unit.label} · {selected.values ? visible.map((key) => `${curveSeries[key]} ${selected.values?.[key] === undefined ? '–' : `${fmt(selected.values[key]!)} m`}`).join(' · ') : 'Ausserhalb des Gültigkeitsbereichs'}</p>}
            {samples.some(({ values }) => !values) && <p>Unterbrechungen kennzeichnen Punkte ohne gültiges Rechenergebnis.</p>}
            <details className="pump-disclosure"><summary>Berechnete Kennlinienpunkte</summary>
              <DataTable><thead><tr><th>Q [{unit.label}]</th>{available.map((key) => <th key={key}>{curveSeries[key]} [m]</th>)}</tr></thead><tbody>
                {samples.map(({ flow, values }) => <tr key={flow}><th scope="row">{fmt(fromSI(flow, unit))}</th>{available.map((key) => <td key={key}>{values?.[key] === undefined ? '–' : fmt(values[key]!)}</td>)}</tr>)}
              </tbody></DataTable>
            </details>
          </>
        )}
        <details className="pump-disclosure"><summary>Diagrammbereich und Export</summary>
          <div className="pump-stack">
            <p className="field-description">Q-Minimum und Q-Maximum begrenzen den angezeigten Volumenstrom auf der waagrechten Achse. H-Minimum und H-Maximum begrenzen die Förderhöhe auf der senkrechten Achse. Leere Felder lassen das Diagramm automatisch skalieren.</p>
            <div className="pump-fields pump-form-row">
              <QuantityField label="Q-Minimum" value={ranges.from} onValue={(value) => setRanges({ ...ranges, from: value })} units={units.flow} />
              <QuantityField label="Q-Maximum" value={ranges.to} onValue={(value) => setRanges({ ...ranges, to: value })} units={units.flow} />
              <QuantityField label="H-Minimum" value={ranges.low} onValue={(value) => setRanges({ ...ranges, low: value })} units={units.length} />
              <QuantityField label="H-Maximum" value={ranges.high} onValue={(value) => setRanges({ ...ranges, high: value })} units={units.length} />
              <SelectField label="Einheit der Q-Achse" value={flowUnit} onChange={(event) => setFlowUnit(Number(event.currentTarget.value))}>
                {units.flow.map((item, index) => <option key={item.label} value={index}>{item.label}</option>)}
              </SelectField>
            </div>
            <div className="pump-actions">
              <Button variant="secondary" disabled={!validRange} onClick={() => setRanges({ from: from + (to - from) / 4, to: to - (to - from) / 4, low, high })}>Vergrössern</Button>
              <Button variant="secondary" onClick={() => { setRanges({}); setCursor(undefined); }}>Ansicht zurücksetzen</Button>
              <Button variant="secondary" disabled={!available.length} onClick={exportCsv}>CSV exportieren</Button>
              <Button variant="secondary" disabled={!validRange || !available.length} onClick={exportSvg}>SVG exportieren</Button>
            </div>
          </div>
        </details>
      </div>
    </ChartPanel>
  );
}
