import { useId, type CSSProperties } from 'react';
import { ChartPanel } from '../../components/ToolContent';
import { LIGHT_AXIS_MAX_DISTANCE_CM, LIGHT_AXIS_MAX_LUX, lightSourceText, numberText } from './lightChartFormat';
import type { lightOperatingPoint } from './lightOperatingPoint';
import { LightPlotAxes, lightPlot, lightPlotViewBox, lightPlotX as x, lightPlotY as y } from './LightPlotAxes';
import { assessLight, type LightPoint, type plantLight } from './model';
import { LIGHT_GUIDE } from './profiles';

export function PlantLightChart({ name, light, operatingPoint, colour }: {
  name: string;
  light: ReturnType<typeof plantLight>;
  operatingPoint: ReturnType<typeof lightOperatingPoint>;
  colour?: string;
}) {
  const title = useId();
  const markerClip = useId();
  const maxLux = LIGHT_AXIS_MAX_LUX;
  const maxDistance = LIGHT_AXIS_MAX_DISTANCE_CM;
  const distanceInScale = (distance: number) => distance >= 0 && distance <= maxDistance;
  const inScale = (point: LightPoint) => point.lux <= maxLux && distanceInScale(point.distanceCm);
  const points = light.points.filter(inScale);
  const { target, idealLux, idealDistanceCm, idealSource, lux, distanceCm, distanceRangeCm, source, deviationLux } = operatingPoint;
  const { top, bottom } = lightPlot;
  const pointY = y(distanceCm);
  const idealX = x(idealLux);
  const idealY = y(idealDistanceCm);
  const targetDistanceText = numberText(idealSource === 'model' ? Math.round(idealDistanceCm) : idealDistanceCm);
  const actualX = x(lux);
  const overlap = Math.hypot(actualX - idealX, idealY - pointY) < 12;
  const outOfScale = lux > maxLux || !distanceInScale(distanceCm);
  const sourceText = lightSourceText[source];
  const status = operatingPoint.targetKnown ? assessLight(lux, target) : 'unknown';
  const verdict = {
    low: ['Zu wenig Licht', 'Miss an einem helleren Standort oder näher an der LED.'],
    target: ['Licht passt', 'Der Wert liegt im Zielbereich dieser Pflanze.'],
    high: ['Zu viel Licht', 'Prüfe einen Standort mit mehr Abstand zur LED.'],
    unknown: ['Zielbereich offen', 'Für diese Pflanze fehlt ein ausreichend belegter Lichtzielbereich.'],
  }[status];
  const deviation = deviationLux === 0 ? 'Auf der Zielmitte' :
    `${numberText(Math.abs(deviationLux))} Lux ${deviationLux < 0 ? 'unter' : 'über'} der Zielmitte`;

  return <ChartPanel title="Optimalaufstellung">
    <div className="cabinet-light-verdict" data-light-verdict={status} aria-live="polite">
      <strong>{source !== 'measured' && 'Geschätzt · '}{verdict[0]}</strong>
      <span className="field-description">{verdict[1]}</span>
      {operatingPoint.targetKnown && <><span><strong>Zielabstand ca. {targetDistanceText} cm</strong> <span className="field-description">({idealSource === 'model' ? 'LED-Modell' : 'Messreihe'})</span></span>
        <span className="field-description">{deviation}</span></>}
      {(source === 'model' || idealSource === 'model') && <span className="field-description">Glasböden und Schatten können die LED-Schätzung verändern.</span>}
      {outOfScale && <span className="field-description">Der Standortwert liegt ausserhalb der Skala und ist am Rand markiert.</span>}
    </div>
    <svg className="cabinet-light-chart" viewBox={lightPlotViewBox} role="img" aria-labelledby={title} style={{ '--plant-colour': colour } as CSSProperties}>
      <title id={title}>{`${name} · Beleuchtungsstärke in Lux und Blattabstand zur LED in cm`}</title>
      <defs><clipPath id={markerClip}><rect x={0} y={top} width={420} height={bottom - top} /></clipPath></defs>
      {operatingPoint.targetKnown && <rect className="cabinet-target-band" x={x(target[0])} y={top} width={x(target[1]) - x(target[0])} height={bottom - top}>
        <title>{`Zielbereich ${numberText(target[0])}–${numberText(target[1])} Lux`}</title>
      </rect>}
      <LightPlotAxes />
      {!!operatingPoint.modelPoints?.length && <polyline className="cabinet-fixture-curve" points={operatingPoint.modelPoints.map((point) => `${x(point.lux)},${y(point.distanceCm)}`).join(' ')} />}
      {light.points.map((sample, index) => {
        const next = light.points[index + 1];
        return next && inScale(sample) && inScale(next) && <line key={sample.distanceCm} className="cabinet-calibration-line"
          x1={x(sample.lux)} y1={y(sample.distanceCm)} x2={x(next.lux)} y2={y(next.distanceCm)} />;
      })}
      {points.map((sample) => <circle className="cabinet-calibration-dot" key={sample.distanceCm}
        cx={x(sample.lux)} cy={y(sample.distanceCm)} r={3.5}>
        <title>{`${numberText(sample.distanceCm)} cm · ${numberText(sample.lux)} Lux`}</title>
      </circle>)}
      {operatingPoint.targetKnown && <line className="cabinet-chart-deviation" x1={idealX} x2={actualX} y1={idealY} y2={pointY} />}
      <g clipPath={`url(#${markerClip})`}>
        {operatingPoint.targetDistanceRangeCm && <ellipse className="cabinet-target-ellipse" cx={idealX} cy={idealY}
          rx={Math.max(6, Math.abs(x(target[1]) - x(target[0])) / 2)}
          ry={Math.max(5, Math.abs(y(operatingPoint.targetDistanceRangeCm[1]) - y(operatingPoint.targetDistanceRangeCm[0])) / 2)}>
          <title>{operatingPoint.targetQuality === 'evidenced' ? 'Optimaler Bereich entlang der Lichtkurve' : 'Geschätzter optimaler Bereich entlang der Lichtkurve'}</title>
        </ellipse>}
        {operatingPoint.targetKnown && <path className="cabinet-ideal-point" d="M0 -6L6 0L0 6L-6 0Z" transform={`translate(${idealX} ${idealY})`}>
          <title>{`Zielmitte · ${numberText(idealLux)} Lux bei ca. ${targetDistanceText} cm`}</title>
        </path>}
        <g className="cabinet-specimen-point" data-light-source={source}>
          <title>{`${sourceText} · ${numberText(lux)} Lux bei ${distanceRangeCm ? 'ca. ' : ''}${numberText(distanceCm)} cm`}</title>
          {distanceRangeCm && <line className="cabinet-chart-distance-range" x1={actualX} x2={actualX} y1={y(distanceRangeCm[0])} y2={y(distanceRangeCm[1])} />}
          <circle className="cabinet-actual-point" cx={actualX} cy={pointY} r={distanceRangeCm ? 13 : 6}
            data-outlined={Boolean(distanceRangeCm) || overlap} />
        </g>
      </g>
    </svg>
    <ul className="cabinet-chart-legend">
      {operatingPoint.targetKnown && <><li><span className="cabinet-chart-key" data-key="target" aria-hidden="true" /><a href={LIGHT_GUIDE} target="_blank" rel="noreferrer">Zielbereich</a> {numberText(target[0])}–{numberText(target[1])} Lux</li>
        <li><span className="cabinet-chart-key" data-key="ideal" aria-hidden="true" />Zielmitte {numberText(idealLux)} Lux
          {!distanceInScale(idealDistanceCm) && ' · Zielabstand am Skalenrand dargestellt'}</li></>}
      <li><span className="cabinet-chart-key" data-key={source} aria-hidden="true" />
        Standortwert {numberText(lux)} Lux ({sourceText})
      </li>
      {operatingPoint.targetDistanceRangeCm && <li>Oval · {operatingPoint.targetQuality === 'evidenced' ? 'optimaler Bereich' : 'geschätzter optimaler Bereich'}</li>}
      {light.dli !== undefined && <li>Tägliche Lichtmenge {numberText(light.dli)} mol/m²/Tag</li>}
      {light.points.length > 0 && <li><span className="cabinet-chart-key" data-key="calibration" aria-hidden="true" />
        Referenzmessungen{points.length < light.points.length && ' · Werte ausserhalb der Skala ausgeblendet'}
      </li>}
    </ul>
  </ChartPanel>;
}
