import { useId } from 'react';
import { formatNumber as fmt } from './units';

export interface PlotPoint { x: number; y?: number; label?: string }
export interface PlotSeries {
  key: string;
  title: string;
  points: readonly PlotPoint[];
  dashed?: boolean;
  markers?: boolean;
}

export interface PlotBand { x1: number; x2: number; a: number; b: number; c: number; d: number; positive: boolean }

export function HydraulicPlot({ title, series, xLabel, yLabel, xRange, stations, bands }: {
  title: string;
  series: readonly PlotSeries[];
  xLabel: string;
  yLabel: string;
  xRange?: readonly [number, number];
  stations?: readonly { x: number; label: string }[];
  bands?: readonly PlotBand[];
}) {
  const id = useId();
  let minX = xRange?.[0] ?? Infinity;
  let maxX = xRange?.[1] ?? -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const { points } of series) {
    for (const { x, y } of points) {
      if (!Number.isFinite(x) || y === undefined || !Number.isFinite(y)) continue;
      if (!xRange) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (!Number.isFinite(minY) || !Number.isFinite(minX)) return <p className="field-description">Für dieses Diagramm fehlen auswertbare Daten.</p>;
  if (minX === maxX) { minX -= 0.5; maxX += 0.5; }
  const padding = (maxY - minY) * 0.07 || Math.max(0.25, Math.abs(maxY) * 0.07);
  minY -= padding;
  maxY += padding;
  if (!(maxX > minX && maxY > minY && Number.isFinite(maxY - minY) && Number.isFinite(maxX - minX))) return <p className="field-description">Der Wertebereich kann nicht dargestellt werden.</p>;
  const box = { left: 76, right: 618, top: 16, bottom: 227 };
  const px = (value: number) => box.left + (value - minX) / (maxX - minX) * (box.right - box.left);
  const py = (value: number) => box.bottom - (value - minY) / (maxY - minY) * (box.bottom - box.top);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return <div className="pump-stack">
    <svg className="hydraulic-plot" viewBox="0 0 650 273" role="img" aria-label={title}>
      <defs><clipPath id={id}><rect x={box.left} y={box.top} width={box.right - box.left} height={box.bottom - box.top} /></clipPath></defs>
      {ticks.map((fraction) => {
        const q = minX + fraction * (maxX - minX);
        const h = minY + fraction * (maxY - minY);
        return <g key={fraction}><line x1={box.left} x2={box.right} y1={py(h)} y2={py(h)} />
          <text x={box.left - 6} y={py(h) + 4} textAnchor="end">{fmt(h)}</text>
          {!stations && <><line x1={px(q)} x2={px(q)} y1={box.top} y2={box.bottom} /><text x={px(q)} y="246" textAnchor="middle">{fmt(q)}</text></>}
        </g>;
      })}
      {stations?.map(({ x, label }) => <g key={x}><line x1={px(x)} x2={px(x)} y1={box.top} y2={box.bottom} /><text x={px(x)} y="246" textAnchor="middle">{label}</text></g>)}
      <text x="345" y="267" textAnchor="middle">{xLabel}</text>
      <text x="13" y="118" textAnchor="middle" transform="rotate(-90 13 118)">{yLabel}</text>
      <g clipPath={'url(#' + id + ')'}>
        {bands?.map(({ x1, x2, a, b, c, d, positive }, index) => <polygon key={index} className="hydraulic-band"
          data-positive={positive} points={[[px(x1), py(a)], [px(x2), py(b)], [px(x2), py(c)], [px(x1), py(d)]].map((pair) => pair.join(',')).join(' ')} />)}
        {series.map(({ key, title: name, points, dashed, markers }) => {
          let started = false;
          const data = points.map(({ x, y }) => {
            if (!Number.isFinite(x) || y === undefined || !Number.isFinite(y)) { started = false; return ''; }
            const next = (started ? 'L' : 'M') + px(x) + ' ' + py(y);
            started = true;
            return next;
          }).join(' ');
          return <g key={key} data-series={key}>
            {!markers && <path d={data} strokeDasharray={dashed ? '5 5' : undefined} />}
            {(markers || points.filter(({ y }) => y !== undefined).length === 1) && points.map(({ x, y, label }, index) =>
              y !== undefined && Number.isFinite(x) && Number.isFinite(y) ? <circle key={index} cx={px(x)} cy={py(y)} r="4.1"><title>{label ?? name + ' · ' + fmt(x) + ' / ' + fmt(y)}</title></circle> : null)}
          </g>;
        })}
      </g>
    </svg>
    <ul className="technical-legend" aria-label="Diagrammlegende">
      {series.map(({ key, title: label }) => <li key={key} data-series={key}>{label}</li>)}
    </ul>
  </div>;
}
