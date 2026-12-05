import type { Unit } from '../../lib/quantity';

export { formatNumber, fromSI, parseDecimal, toSI, type Unit } from '../../lib/quantity';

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
