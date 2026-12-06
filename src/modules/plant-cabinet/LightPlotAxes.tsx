import { LIGHT_AXIS_MAX_DISTANCE_CM, LIGHT_AXIS_MAX_LUX, numberText } from './lightChartFormat';

export const lightPlot = { left: 57, right: 395, top: 21, bottom: 207 };
export const lightPlotViewBox = '0 0 420 255';

export function lightPlotX(lux: number) {
  return lightPlot.left + (lightPlot.right - lightPlot.left) * Math.max(0, Math.min(lux / LIGHT_AXIS_MAX_LUX, 1));
}

export function lightPlotY(distanceCm: number) {
  return lightPlot.top + (lightPlot.bottom - lightPlot.top) * Math.max(0, Math.min(distanceCm / LIGHT_AXIS_MAX_DISTANCE_CM, 1));
}

export function LightPlotAxes() {
  const { left, right, top, bottom } = lightPlot;
  return <>
    {[0, 1, 2, 3, 4].map((step) => {
      const luxTick = LIGHT_AXIS_MAX_LUX * step / 4;
      const distanceTick = LIGHT_AXIS_MAX_DISTANCE_CM * step / 4;
      return <g key={step}>
        <path className="cabinet-chart-grid" d={`M${lightPlotX(luxTick)} ${top}V${bottom}M${left} ${lightPlotY(distanceTick)}H${right}`} />
        <text x={lightPlotX(luxTick)} y={227} textAnchor="middle">{numberText(luxTick)}</text>
        <text x={left - 9} y={lightPlotY(distanceTick)} dy=".35em" textAnchor="end">{numberText(distanceTick)}</text>
      </g>;
    })}
    <path className="cabinet-chart-axes" d={`M${left} ${top}V${bottom}H${right}`} />
    <text x={(left + right) / 2} y={248} textAnchor="middle">Beleuchtungsstärke [Lux]</text>
    <text transform="translate(15 113) rotate(-90)" textAnchor="middle">Blattabstand zur LED [cm]</text>
  </>;
}
