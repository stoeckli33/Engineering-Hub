import { estimatedLeafPosition, interpolateLux, plantLight, type CabinetData, type LightPoint, type Plant } from './model';
import { PROFILES } from './profiles';
import { estimateLampLux, estimateTargetDistance } from './lampLightEstimate';

export interface LightOperatingPoint {
  target: readonly [number, number];
  idealLux: number;
  idealDistanceCm: number;
  idealSource: 'calibration' | 'model';
  lux: number;
  source: 'measured' | 'estimated' | 'provisional' | 'model';
  deviationLux: number;
  distanceCm: number;
  distanceRangeCm?: readonly [number, number];
}

function distanceAtLux(points: readonly LightPoint[], target: number): number | undefined {
  for (const [index, point] of points.entries()) {
    if (point.lux === target) return point.distanceCm;
    const next = points[index + 1];
    if (next && target > Math.min(point.lux, next.lux) && target < Math.max(point.lux, next.lux)) {
      const fraction = (target - point.lux) / (next.lux - point.lux);
      return point.distanceCm + fraction * (next.distanceCm - point.distanceCm);
    }
  }
}

export function lightOperatingPoint(data: CabinetData, plant: Plant, light = plantLight(data, plant)): LightOperatingPoint {
  const target = PROFILES[plant.species].targetLux;
  const idealLux = target[0] + (target[1] - target[0]) / 2;
  let { distanceCm, lux } = light;
  let source: LightOperatingPoint['source'] = light.source ?? 'model';
  let distanceRangeCm: LightOperatingPoint['distanceRangeCm'];

  if (distanceCm === undefined) {
    ({ distanceCm, distanceRangeCm } = estimatedLeafPosition(data, plant.shelf, plant.stage));

    if (lux === undefined) {
      lux = interpolateLux(light.points, distanceCm);
      if (lux !== undefined) source = 'provisional';
    }
  }

  const idealDistanceCm = distanceAtLux(light.points, idealLux);
  const actualLux = lux ?? estimateLampLux(distanceCm);

  return {
    target, idealLux, idealDistanceCm: idealDistanceCm ?? estimateTargetDistance(idealLux),
    idealSource: idealDistanceCm === undefined ? 'model' : 'calibration', lux: actualLux, source,
    deviationLux: actualLux - idealLux,
    distanceCm: Math.min(distanceCm, Number.MAX_VALUE), distanceRangeCm,
  };
}
