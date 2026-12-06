import { useId } from 'react';
import { ChartPanel } from '../../components/ToolContent';
import { LIGHT_AXIS_MAX_DISTANCE_CM, LIGHT_AXIS_MAX_LUX, lightSourceText, numberText } from './lightChartFormat';
import type { lightOperatingPoint } from './lightOperatingPoint';
import { assessLight, type LightPoint, type plantLight } from './model';
import { LIGHT_GUIDE } from './profiles';

export function PlantLightChart({ name, light, operatingPoint }: {
  name: string;
  light: ReturnType<typeof plantLight>;
  operatingPoint: ReturnType<typeof lightOperatingPoint>;
}) {
  const title = useId();
  const maxLux = LIGHT_AXIS_MAX_LUX;
  const maxDistance = LIGHT_AXIS_MAX_DISTANCE_CM;
  const inScale = (point: LightPoint) => point.lux <= maxLux && point.distanceCm <= maxDistance;
  const points = light.points.filter(inScale);
  const { target, idealLux, idealDistanceCm, lux, distanceCm, distanceRangeCm, source, deviationLux } = operatingPoint;
  const left = 57, right = 395, top = 21, bottom = 207;
  const x = (luxValue: number) => left + (right - left) * Math.min(luxValue / maxLux, 1);
  const y = (distance: number) => top + (bottom - top) * Math.min(distance / maxDistance, 1);
  const pointY = y(distanceCm);
  const idealX = x(idealLux);
  const idealY = idealDistanceCm === undefined ? top - 10 : y(idealDistanceCm);
  const actualX = lux === undefined ? undefined : x(lux);
  const overlap = actualX !== undefined && Math.hypot(actualX - idealX, idealY - pointY) < 12;
  const outOfScale = lux !== undefined && (lux > maxLux || distanceCm > maxDistance);
  const sourceText = source && lightSourceText[source];
  const status = assessLight(light.lux, target);
  const verdict = {
    low: ['Zu wenig Licht', 'Miss an einem helleren Standort oder näher an der LED.'],
    target: ['Licht passt', 'Der Wert liegt im Zielbereich dieser Pflanze.'],
    high: ['Zu viel Licht', 'Prüfe einen Standort mit mehr Abstand zur LED.'],
    unknown: source === 'provisional' ? ['Vorläufige Schätzung', 'Der Luxwert basiert auf der Grössenkategorie und der Messreihe.']
      : ['Luxmessung fehlt', 'Ergänze einen Luxmesswert am Blatt oder eine Messreihe für diese Etage.'],
  }[status];
  const deviation = deviationLux === undefined ? undefined : deviationLux === 0 ? 'Auf der Zielmitte' :
    `${numberText(Math.abs(deviationLux))} Lux ${deviationLux < 0 ? 'unter' : 'über'} der Zielmitte`;

  return <ChartPanel title="Optimalaufstellung">
    <div className="cabinet-light-verdict" data-light-verdict={status} aria-live="polite">
      <strong>{verdict[0]}</strong>
      <span className="field-description">{verdict[1]}</span>
      {deviation && <span className="field-description">{deviation}</span>}
      {outOfScale && <span className="field-description">Der Istwert liegt ausserhalb der Skala und ist am Rand markiert.</span>}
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
      {light.points.map((sample, index) => {
        const next = light.points[index + 1];
        return next && inScale(sample) && inScale(next) && <line key={sample.distanceCm} className="cabinet-calibration-line"
          x1={x(sample.lux)} y1={y(sample.distanceCm)} x2={x(next.lux)} y2={y(next.distanceCm)} />;
      })}
      {points.map((sample) => <circle className="cabinet-calibration-dot" key={sample.distanceCm}
        cx={x(sample.lux)} cy={y(sample.distanceCm)} r={3.5}>
        <title>{numberText(sample.distanceCm)} cm · {numberText(sample.lux)} Lux</title>
      </circle>)}
      {idealDistanceCm === undefined && <line className="cabinet-chart-ideal-guide" x1={idealX} x2={idealX} y1={top} y2={bottom} />}
      {actualX !== undefined && <line className="cabinet-chart-deviation" x1={idealX} x2={actualX}
        y1={idealDistanceCm === undefined ? pointY : idealY} y2={pointY} />}
      <path className="cabinet-ideal-point" d="M0 -6L6 0L0 6L-6 0Z" transform={`translate(${idealX} ${idealY})`}>
        <title>Zielmitte · {numberText(idealLux)} Lux</title>
      </path>
      {lux !== undefined && actualX !== undefined && <g className="cabinet-specimen-point" data-light-source={source}>
        <title>{sourceText} · {numberText(lux)} Lux bei {distanceRangeCm ? 'ca. ' : ''}{numberText(distanceCm)} cm</title>
        {distanceRangeCm && <line className="cabinet-chart-distance-range" x1={actualX} x2={actualX} y1={y(distanceRangeCm[0])} y2={y(distanceRangeCm[1])} />}
        <circle className="cabinet-actual-point" cx={actualX} cy={pointY} r={distanceRangeCm ? 13 : 6}
          data-outlined={Boolean(distanceRangeCm) || overlap} />
      </g>}
    </svg>
    <ul className="cabinet-chart-legend">
      <li><span className="cabinet-chart-key" data-key="target" aria-hidden="true" /><a href={LIGHT_GUIDE} target="_blank" rel="noreferrer">Zielbereich</a> {numberText(target[0])}–{numberText(target[1])} Lux</li>
      <li><span className="cabinet-chart-key" data-key="ideal" aria-hidden="true" />Zielmitte {numberText(idealLux)} Lux
        {idealDistanceCm === undefined ? ' (Richtwert)' : ` bei ca. ${numberText(idealDistanceCm)} cm`}</li>
      <li><span className="cabinet-chart-key" data-key={source ?? 'unknown'} aria-hidden="true" />
        {lux === undefined ? 'Istwert offen' : `Istwert ${numberText(lux)} Lux (${sourceText})`}
      </li>
      {light.points.length > 0 && <li><span className="cabinet-chart-key" data-key="calibration" aria-hidden="true" />
        Referenzmessungen{points.length < light.points.length && ' · Werte ausserhalb der Skala ausgeblendet'}
      </li>}
    </ul>
  </ChartPanel>;
}
