export interface Unit {
  label: string;
  factor: number;
  offset?: number;
}

export function toSI(value: number, unit: Unit): number {
  return value * unit.factor + (unit.offset ?? 0);
}

export function fromSI(value: number, unit: Unit): number {
  return (value - (unit.offset ?? 0)) / unit.factor;
}

export function parseDecimal(text: string): number | undefined {
  const value = text.trim();
  if (value === '') return undefined;
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(value)) return NaN;

  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : NaN;
}

const decimalFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: false,
});

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '–';
  const magnitude = Math.abs(value);
  if ((magnitude > 0 && magnitude < 0.1) || magnitude >= 1e9) return value.toExponential(2);

  return decimalFormat.format(value === 0 ? 0 : value);
}
