export interface Unit {
  label: string;
  factor: number;
  offset?: number;
}

export const gravity = 9.81;
export const finite = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value);
export const units = {
  flow: [{ label: 'm³/h', factor: 1 / 3600 }, { label: 'm³/s', factor: 1 }, { label: 'l/s', factor: 0.001 }, { label: 'l/min', factor: 1 / 60000 }],
  massFlow: [{ label: 'kg/s', factor: 1 }, { label: 'kg/h', factor: 1 / 3600 }],
  length: [{ label: 'm', factor: 1 }, { label: 'mm', factor: 0.001 }],
  area: [{ label: 'm²', factor: 1 }, { label: 'cm²', factor: 0.0001 }, { label: 'mm²', factor: 0.000001 }],
  pressure: [{ label: 'bar', factor: 100000 }, { label: 'Pa', factor: 1 }, { label: 'kPa', factor: 1000 }, { label: 'MPa', factor: 1000000 }, { label: 'mWS', factor: 1000 * gravity }],
  power: [{ label: 'kW', factor: 1000 }, { label: 'W', factor: 1 }, { label: 'MW', factor: 1000000 }],
  dynamicViscosity: [{ label: 'mPa·s', factor: 0.001 }, { label: 'Pa·s', factor: 1 }, { label: 'cP', factor: 0.001 }],
  kinematicViscosity: [{ label: 'mm²/s', factor: 0.000001 }, { label: 'm²/s', factor: 1 }, { label: 'cSt', factor: 0.000001 }],
  velocity: [{ label: 'm/s', factor: 1 }],
  density: [{ label: 'kg/m³', factor: 1 }],
  temperature: [{ label: '°C', factor: 1, offset: 273.15 }, { label: 'K', factor: 1 }],
  heatCapacity: [{ label: 'J/(kg·K)', factor: 1 }, { label: 'kJ/(kg·K)', factor: 1000 }],
  percent: [{ label: '%', factor: 0.01 }],
  number: [{ label: '–', factor: 1 }],
  quadratic: [{ label: 'm/(m³/h)²', factor: 3600 ** 2 }, { label: 'm/(m³/s)²', factor: 1 }, { label: 'm/(l/s)²', factor: 1e6 }],
  speed: [{ label: 'min⁻¹', factor: 2 * Math.PI / 60 }, { label: 'rad/s', factor: 1 }],
  angle: [{ label: '°', factor: Math.PI / 180 }],
} satisfies Record<string, Unit[]>;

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
