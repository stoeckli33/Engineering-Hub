import { HydraulicPlot, type PlotSeries } from './HydraulicPlot';
import type { OperatingMarkers } from './SystemChart';
import type { PumpCurveData } from './pumpCharacteristics';
import { TechnicalVisual } from './TechnicalVisual';

const specifications = [
  { id: 'efficiency', axis: 'η [%]', factor: 100 },
  { id: 'shaft', axis: 'P_W [kW]', factor: 0.001 },
  { id: 'required', axis: 'NPSH [m]', factor: 1 },
] as const;

export function PumpPerformanceDiagrams({ curve, markers, range }: {
  curve: PumpCurveData;
  markers: OperatingMarkers;
  range: readonly [number, number];
}) {
  return specifications.map(({ id, axis, factor }) => {
    const measured = curve.series[id];
    if (measured.length < 2) return null;
    const series: PlotSeries[] = [{ key: 'pump', title: 'Eingegebene Herstellerdaten · linear interpoliert',
      points: measured.map(({ flow, value }) => ({ x: flow * 3600, y: value * factor })) }];
    for (const [key, title, points] of ([
      ['soll', 'Soll-Betriebspunkt', markers.soll ? [markers.soll] : []],
      ['ist', 'Ist-Betriebspunkt', markers.ist ?? []], ['bep', 'BEP', markers.bep ? [markers.bep] : []],
    ] as const)) {
      const known = points.flatMap((point) => point[id] === undefined ? [] : [{ x: point.flow * 3600, y: point[id]! * factor }]);
      if (known.length) series.push({ key, title, points: known, markers: true });
    }
    return <TechnicalVisual key={id} id={id}>
      <HydraulicPlot title={axis + ' über Volumenstrom'} xLabel="Q [m³/h]" yLabel={axis} xRange={[range[0] * 3600, range[1] * 3600]} series={series} />
    </TechnicalVisual>;
  });
}
