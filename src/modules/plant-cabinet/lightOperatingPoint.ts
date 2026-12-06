import { interpolateLux, lampUnderside, plantLight, type CabinetData, type Plant } from './model';
import { PROFILES } from './profiles';

export interface LightOperatingPoint {
  target: readonly [number, number];
  idealLux: number;
  lux?: number;
  source?: 'measured' | 'estimated' | 'provisional';
  deviationLux?: number;
  distanceCm: number;
  distanceRangeCm?: readonly [number, number];
}

export function lightOperatingPoint(data: CabinetData, plant: Plant, light = plantLight(data, plant)): LightOperatingPoint {
  const target = PROFILES[plant.species].targetLux;
  const idealLux = target[0] + (target[1] - target[0]) / 2;
  let { distanceCm, lux } = light;
  let source: LightOperatingPoint['source'] = light.source;
  let distanceRangeCm: LightOperatingPoint['distanceRangeCm'];

  if (distanceCm === undefined) {
    const maximum = Math.min(lampUnderside(data, plant.shelf), Number.MAX_VALUE);
    const minimum = Math.max(0, maximum - data.shelves[plant.shelf].heightCm);
    distanceRangeCm = [minimum, maximum];
    distanceCm = minimum + (maximum - minimum) / 2;

    if (lux === undefined) {
      lux = interpolateLux(light.points, distanceCm);
      if (lux !== undefined) source = 'provisional';
    }
  }

  return {
    target, idealLux, lux, source,
    deviationLux: lux === undefined ? undefined : lux - idealLux,
    distanceCm: Math.min(distanceCm, Number.MAX_VALUE), distanceRangeCm,
  };
}
