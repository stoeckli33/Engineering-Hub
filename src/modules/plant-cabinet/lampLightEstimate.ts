// COP2065 reference from the manufacturer: 268 µmol/m²/s at 15 cm across a white test surface.
// Approximate conversion for white LEDs. The actual spectrum and cabinet affect the Lux value.
export const WHITE_LED_CONVERSION_SOURCE = 'https://www.parcharts.com/tools/lux-to-ppfd/';
const referenceDistanceCm = 15;
const referenceLux = 268 * 67;
const halfLampLengthCm = 47 / 2;

// A uniformly emitting strip viewed perpendicularly from its centre.
const lampFactor = referenceLux * referenceDistanceCm * Math.hypot(referenceDistanceCm, halfLampLengthCm);

export function estimateLampLux(distanceCm: number) {
  const distance = Math.max(referenceDistanceCm, distanceCm);
  return Math.round(lampFactor / distance / Math.hypot(distance, halfLampLengthCm) / 10) * 10;
}

export function estimateTargetDistance(lux: number) {
  const product = lampFactor / lux;
  const halfLengthSquared = halfLampLengthCm ** 2;
  return Math.sqrt((Math.hypot(halfLengthSquared, 2 * product) - halfLengthSquared) / 2);
}
