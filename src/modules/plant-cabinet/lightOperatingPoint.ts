import { estimatedLeafPosition, interpolateLux, lampUnderside, plantLight, type CabinetData, type LightPoint, type Plant } from './model';
import { getPlantProfile } from './profiles';
import { estimateLampLux, estimateTargetDistance, LUX_PER_PPFD } from './lampLightEstimate';
import { fixtureLighting } from './cabinetLighting';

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
  targetDistanceRangeCm?: readonly [number, number];
  targetQuality?: string;
  targetKnown: boolean;
  modelPoints?: LightPoint[];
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
  const profile = getPlantProfile(plant.species);
  const requirements = profile.lightRequirements;
  const ppfd = plant.position !== undefined ? requirements?.ppfd : undefined;
  const target = ppfd ? [ppfd[0] * LUX_PER_PPFD, ppfd[2] * LUX_PER_PPFD] as const : profile.targetLux;
  const idealLux = ppfd ? ppfd[1] * LUX_PER_PPFD : target[0] + (target[1] - target[0]) / 2;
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

  const maximumHeight = Math.min(lampUnderside(data, plant.shelf), data.shelves[plant.shelf].heightCm);
  const modelPoints = plant.position === undefined ? [] : Array.from({ length: 31 }, (_, index) => {
    const fixtures = fixtureLighting(data, plant.shelf, maximumHeight * (30 - index) / 30, plant.position);
    return { distanceCm: Math.min(...fixtures.map(({ distanceCm }) => distanceCm)),
      lux: fixtures.reduce((sum, lamp) => sum + (lamp.hours > 0 ? lamp.ppfd * LUX_PER_PPFD : 0), 0) };
  }).filter(({ distanceCm, lux }) => Number.isFinite(distanceCm) && Number.isFinite(lux));
  const inverseDistance = (value: number) => distanceAtLux(light.points, value) ?? distanceAtLux(modelPoints, value);
  const idealDistanceCm = inverseDistance(idealLux);
  const actualLux = lux ?? (light.ppfd === undefined ? estimateLampLux(distanceCm) : light.ppfd * LUX_PER_PPFD);
  const near = inverseDistance(target[1]);
  const far = inverseDistance(target[0]);
  const overlaps = modelPoints.some(({ lux }) => lux >= target[0] && lux <= target[1]);
  const distanceBounds = modelPoints.length && overlaps ? [near ?? modelPoints[0].distanceCm, far ?? modelPoints.at(-1)!.distanceCm] as const
    : plant.position === undefined ? [near ?? estimateTargetDistance(target[1]), far ?? estimateTargetDistance(target[0])] as const : undefined;
  const usableTarget = requirements?.quality !== 'unknown' && (requirements?.ppfd !== undefined || plant.position === undefined);

  return {
    target, idealLux, idealDistanceCm: idealDistanceCm ?? estimateTargetDistance(idealLux),
    idealSource: distanceAtLux(light.points, idealLux) === undefined ? 'model' : 'calibration', lux: actualLux, source,
    deviationLux: actualLux - idealLux,
    distanceCm: Math.min(distanceCm, Number.MAX_VALUE), distanceRangeCm,
    targetDistanceRangeCm: usableTarget ? distanceBounds : undefined, targetQuality: requirements?.quality, targetKnown: usableTarget, modelPoints,
  };
}
