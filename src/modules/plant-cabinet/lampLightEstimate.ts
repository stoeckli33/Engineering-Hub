// COP2065 reference from the manufacturer: 268 µmol/m²/s at 15 cm across a white test surface.
// Approximate conversion for white LEDs. The actual spectrum and cabinet affect the Lux value.
export const WHITE_LED_CONVERSION_SOURCE = 'https://www.parcharts.com/tools/lux-to-ppfd/';
export const LUX_PER_PPFD = 67;
export const COSMORROW = {
  id: 'COP2065', watts: 20, voltage: 24, nominalLengthCm: 50, actualLengthCm: 47, colourTemperatureK: 6500,
  reference: { distanceCm: 15, ppfd: 268, areaCm: [60, 40] },
  source: 'https://www.secretjardin.com/wp-content/uploads/2023/09/20230515-COP-BULBS-DATASHEET.pdf#page=2',
} as const;
const referenceDistanceCm = 15;
const referenceLux = COSMORROW.reference.ppfd * LUX_PER_PPFD;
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
