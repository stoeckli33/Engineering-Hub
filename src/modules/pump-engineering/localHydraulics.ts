import { formatNumber, gravity } from './units';
import type { Unit } from './units';
import { units } from './units';

export type LocalTarget = 'velocity' | 'diameter' | 'friction' | 'zeta';
export type LocalInput = 'flow' | 'diameter' | 'velocity' | 'length' | 'head';
export type LocalValues = Partial<Record<LocalInput, number>>;

export const localInputs = {
  flow: { label: 'Volumenstrom Q', units: units.flow },
  diameter: { label: 'Rohrinnendurchmesser D', units: units.length },
  velocity: { label: 'Strömungsgeschwindigkeit v', units: units.velocity },
  length: { label: 'Rohrlänge L', units: units.length },
  head: { label: 'Verlusthöhe Hᵥ', units: units.length },
} satisfies Record<LocalInput, { label: string; units: Unit[] }>;

interface LocalCalculationDefinition {
  label: string;
  keys: readonly LocalInput[];
  formula: string;
  unit?: string;
  calculate: (values: Record<LocalInput, number>) => number;
  substitute: (values: Record<LocalInput, number>) => string;
}

const fmt = formatNumber;

export const localCalculations = {
  velocity: {
    label: 'Strömungsgeschwindigkeit v', keys: ['flow', 'diameter'], formula: 'v = 4·Q/(π·D²)', unit: 'm/s',
    calculate: ({ flow, diameter }) => 4 * flow / (Math.PI * diameter ** 2),
    substitute: ({ flow, diameter }) => `v = 4·(${fmt(flow)} m³/s)/(π·(${fmt(diameter)} m)²)`,
  },
  diameter: {
    label: 'Rohrinnendurchmesser D', keys: ['flow', 'velocity'], formula: 'D = √(4·Q/(π·v))', unit: 'm',
    calculate: ({ flow, velocity }) => Math.sqrt(4 * flow / (Math.PI * velocity)),
    substitute: ({ flow, velocity }) => `D = √(4·(${fmt(flow)} m³/s)/(π·(${fmt(velocity)} m/s)))`,
  },
  friction: {
    label: 'Darcy-Rohrreibungsbeiwert λ', keys: ['head', 'diameter', 'length', 'velocity'], formula: 'λ = 2·g·Hᵥ·D/(L·v²)',
    calculate: ({ head, diameter, length, velocity }) => 2 * gravity * head * diameter / (length * velocity ** 2),
    substitute: ({ head, diameter, length, velocity }) => `λ = 2·(${fmt(gravity)} m/s²)·(${fmt(head)} m)·(${fmt(diameter)} m)/((${fmt(length)} m)·(${fmt(velocity)} m/s)²)`,
  },
  zeta: {
    label: 'Einzelverlustbeiwert ζ', keys: ['head', 'velocity'], formula: 'ζ = 2·g·Hᵥ/v²',
    calculate: ({ head, velocity }) => 2 * gravity * head / velocity ** 2,
    substitute: ({ head, velocity }) => `ζ = 2·(${fmt(gravity)} m/s²)·(${fmt(head)} m)/(${fmt(velocity)} m/s)²`,
  },
} satisfies Record<LocalTarget, LocalCalculationDefinition>;

export function solveLocal(target: LocalTarget, values: LocalValues) {
  const definition: LocalCalculationDefinition = localCalculations[target];
  const missing = definition.keys.filter((key) => values[key] === undefined);
  if (missing.length > 0) return { missing };

  const invalid = definition.keys.filter((key) => {
    const value = values[key]!;
    const allowZero = key === 'head' || (key === 'flow' && target === 'velocity');
    return !Number.isFinite(value) || value < 0 || (!allowZero && value === 0);
  });
  if (invalid.length > 0) return { invalid };

  const complete = values as Record<LocalInput, number>;
  const value = definition.calculate(complete);
  if (!Number.isFinite(value)) return { invalid: definition.keys };

  return { value, substitution: definition.substitute(complete), formula: definition.formula, unit: definition.unit };
}
