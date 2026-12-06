import { estimatedLeafPosition, interpolateLux, plantLight, type CabinetData, type LightPoint, type Plant } from './model';
import { PROFILES } from './profiles';

export interface LightOperatingPoint {
  target: readonly [number, number];
  idealLux: number;
  idealDistanceCm?: number;
  lux?: number;
  source?: 'measured' | 'estimated' | 'provisional';
  deviationLux?: number;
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
  let source: LightOperatingPoint['source'] = light.source;
  let distanceRangeCm: LightOperatingPoint['distanceRangeCm'];

  if (distanceCm === undefined) {
    ({ distanceCm, distanceRangeCm } = estimatedLeafPosition(data, plant.shelf, plant.stage));

    if (lux === undefined) {
      lux = interpolateLux(light.points, distanceCm);
      if (lux !== undefined) source = 'provisional';
    }
  }

  return {
    target, idealLux, idealDistanceCm: distanceAtLux(light.points, idealLux), lux, source,
    deviationLux: lux === undefined ? undefined : lux - idealLux,
    distanceCm: Math.min(distanceCm, Number.MAX_VALUE), distanceRangeCm,
  };
}
