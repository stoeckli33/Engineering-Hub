import { useId } from 'react';
import { ChartPanel } from '../../components/ToolContent';
import { lightSourceText, numberText, scaleLimit } from './lightChartFormat';
import type { lightOperatingPoint } from './lightOperatingPoint';
import { assessLight, type plantLight } from './model';
import { LIGHT_GUIDE } from './profiles';

export function PlantLightChart({ name, light, operatingPoint, height }: {
  name: string;
  light: ReturnType<typeof plantLight>;
  operatingPoint: ReturnType<typeof lightOperatingPoint>;
  height: number;
}) {
  const title = useId();
  const { points } = light;
  const { target, idealLux, lux, distanceCm, distanceRangeCm, source, deviationLux } = operatingPoint;
  const maxLux = scaleLimit(points.reduce((limit, sample) => Math.max(limit, sample.lux), Math.max(target[1], lux ?? 0)));
  const maxDistance = scaleLimit(points.reduce((limit, sample) => Math.max(limit, sample.distanceCm), Math.max(height, distanceCm, 1)));
  const left = 57, right = 395, top = 21, bottom = 207;
  const x = (luxValue: number) => left + (right - left) * (luxValue / maxLux);
  const y = (distance: number) => top + (bottom - top) * (distance / maxDistance);
  const pointY = y(distanceCm);
  const idealX = x(idealLux);
  const actualX = lux === undefined ? undefined : x(lux);
  const overlap = actualX !== undefined && Math.abs(actualX - idealX) < 12;
  const sourceText = source && lightSourceText[source];
  const status = assessLight(light.lux, target);
  const verdict = {
    low: ['Zu wenig Licht', 'Miss an einem helleren Standort oder näher an der LED.'],
    target: ['Licht passt', 'Der Wert liegt im Zielbereich dieser Pflanze.'],
    high: ['Zu viel Licht', 'Prüfe einen Standort mit mehr Abstand zur LED.'],
    unknown: [source === 'provisional' ? 'Vorläufige Schätzung' : 'Licht noch offen', 'Ergänze einen Luxmesswert am Blatt.'],
  }[status];
  const deviation = deviationLux === undefined ? undefined : deviationLux === 0 ? 'Auf der Zielmitte' :
    `${numberText(Math.abs(deviationLux))} Lux ${deviationLux < 0 ? 'unter' : 'über'} der Zielmitte`;

  return <ChartPanel title="Licht-Betriebspunkt">
    <div className="cabinet-light-verdict" data-light-verdict={status} aria-live="polite">
      <strong>{verdict[0]}</strong>
      <span className="field-description">{status === 'unknown' ? light.missing ?? verdict[1] : verdict[1]}</span>
      {deviation && <span className="field-description">{deviation}</span>}
    </div>
    <svg className="cabinet-light-chart" viewBox="0 0 420 255" role="img" aria-labelledby={title}>
      <title id={title}>{name} · Beleuchtungsstärke in Lux und Blattabstand zur LED in cm</title>
      <rect className="cabinet-target-band" x={x(target[0])} y={top} width={x(target[1]) - x(target[0])} height={bottom - top}>
        <title>Zielbereich {numberText(target[0])}–{numberText(target[1])} Lux</title>
      </rect>
      {[0, 1, 2, 3, 4].map((step) => {
        const luxTick = maxLux * (step / 4);
        const distanceTick = maxDistance * (step / 4);
        return <g key={step}>
          <path className="cabinet-chart-grid" d={`M${x(luxTick)} ${top}V${bottom}M${left} ${y(distanceTick)}H${right}`} />
          <text x={x(luxTick)} y={227} textAnchor="middle">{numberText(luxTick)}</text>
          <text x={left - 9} y={y(distanceTick)} dy=".35em" textAnchor="end">{numberText(distanceTick)}</text>
        </g>;
      })}
      <path className="cabinet-chart-axes" d={`M${left} ${top}V${bottom}H${right}`} />
      <text x={(left + right) / 2} y={248} textAnchor="middle">Beleuchtungsstärke [Lux]</text>
      <text transform="translate(15 113) rotate(-90)" textAnchor="middle">Blattabstand [cm]</text>
      {points.length > 1 && <polyline className="cabinet-calibration-line" fill="none"
        points={points.map((sample) => `${x(sample.lux)},${y(sample.distanceCm)}`).join(' ')} />}
      {points.map((sample) => <circle className="cabinet-calibration-dot" key={sample.distanceCm}
        cx={x(sample.lux)} cy={y(sample.distanceCm)} r={3.5}>
        <title>{numberText(sample.distanceCm)} cm · {numberText(sample.lux)} Lux</title>
      </circle>)}
      {actualX !== undefined && <line className="cabinet-chart-deviation" x1={idealX} x2={actualX} y1={pointY} y2={pointY} />}
      <path className="cabinet-ideal-point" d="M0 -6L6 0L0 6L-6 0Z" transform={`translate(${idealX} ${pointY})`}>
        <title>Zielmitte · {numberText(idealLux)} Lux</title>
      </path>
      {lux !== undefined && actualX !== undefined && <g className="cabinet-specimen-point" data-light-source={source}>
        <title>{sourceText} · {numberText(lux)} Lux{distanceRangeCm ? ' · Blattabstand offen' : ` bei ${numberText(distanceCm)} cm`}</title>
        {distanceRangeCm && <line className="cabinet-chart-distance-range" x1={actualX} x2={actualX} y1={y(distanceRangeCm[0])} y2={y(distanceRangeCm[1])} />}
        <circle className="cabinet-actual-point" cx={actualX} cy={pointY} r={distanceRangeCm ? 13 : 6}
          data-outlined={Boolean(distanceRangeCm) || overlap} />
      </g>}
    </svg>
    <ul className="cabinet-chart-legend">
      <li><span className="cabinet-chart-key" data-key="target" aria-hidden="true" /><a href={LIGHT_GUIDE} target="_blank" rel="noreferrer">Zielbereich</a> {numberText(target[0])}–{numberText(target[1])} Lux</li>
      <li><span className="cabinet-chart-key" data-key="ideal" aria-hidden="true" />Zielmitte {numberText(idealLux)} Lux (Richtwert)</li>
      <li><span className="cabinet-chart-key" data-key={source ?? 'unknown'} aria-hidden="true" />
        {lux === undefined ? 'Istwert offen' : `Istwert ${numberText(lux)} Lux (${sourceText})`}
      </li>
      {points.length > 0 && <li><span className="cabinet-chart-key" data-key="calibration" aria-hidden="true" />Referenzmessungen</li>}
    </ul>
    {distanceRangeCm && <p className="cabinet-chart-hint">Ohne Pflanzenhöhe zeigt das Diagramm den Blattabstand näherungsweise in der Mitte des möglichen Bereichs.{lux !== undefined && ' Der grössere Kreis kennzeichnet diese Unsicherheit.'}</p>}
  </ChartPanel>;
}
