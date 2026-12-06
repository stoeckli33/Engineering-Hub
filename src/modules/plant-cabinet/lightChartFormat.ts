const numberFormat = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 1 });

export function numberText(value: number) {
  const magnitude = Math.abs(value);
  return (magnitude > 0 && magnitude < .05) || magnitude >= 1e6 ? value.toExponential(1) : numberFormat.format(value);
}

export const LIGHT_AXIS_MAX_LUX = 12000;
export const LIGHT_AXIS_MAX_DISTANCE_CM = 180;

export const lightSourceText = {
  measured: 'Messwert',
  estimated: 'Schätzung aus Messreihe',
  provisional: 'Grobe Schätzung',
  model: 'LED-Modell',
};
