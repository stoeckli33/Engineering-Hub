const numberFormat = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 1 });

export function numberText(value: number) {
  const magnitude = Math.abs(value);
  return (magnitude > 0 && magnitude < .05) || magnitude >= 1e6 ? value.toExponential(1) : numberFormat.format(value);
}

export function scaleLimit(value: number) {
  const step = 10 ** Math.floor(Math.log10(value / 4));
  const upperLimit = Math.ceil(value / (4 * step)) * (4 * step);
  return Number.isFinite(upperLimit) ? upperLimit : value;
}

export const lightSourceText = {
  measured: 'Messwert',
  estimated: 'Schätzung aus Messreihe',
  provisional: 'Grobe Schätzung',
};
