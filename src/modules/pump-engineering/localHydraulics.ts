import { formatNumber, gravity } from './units';
import type { Unit } from './units';
import { units } from './units';

export type LocalTarget = keyof typeof localCalculations;
export type LocalInput = keyof typeof localInputs;
export type LocalValues = Partial<Record<LocalInput, number>>;

export const localInputs = {
  flow: { label: 'Volumenstrom Q', units: units.flow },
  diameter: { label: 'Rohrinnendurchmesser D', units: units.length },
  velocity: { label: 'Strömungsgeschwindigkeit v', units: units.velocity },
  length: { label: 'Rohrlänge L', units: units.length },
  head: { label: 'Verlusthöhe Hᵥ', units: units.length },
  massFlow: { label: 'Massenstrom ṁ', units: units.massFlow },
  area: { label: 'Querschnitt A', units: units.area },
  pressure: { label: 'Druckdifferenz Δp', units: units.pressure },
  inletPressure: { label: 'Eintrittsdruck pₑ', units: units.pressure },
  outletPressure: { label: 'Austrittsdruck pₐ (gleicher Druckbezug)', units: units.pressure },
  pressureHead: { label: 'Druckhöhenanteil Δp/(ρ·g)', units: units.length },
  dynamicHead: { label: 'Dynamische Förderhöhe Hdyn', units: units.length },
  elevation: { label: 'Geodätischer Höhenunterschied Δz', units: units.length },
  velocityHead: { label: 'Geschwindigkeitshöhendifferenz ΔHvel', units: units.length },
  density: { label: 'Dichte ρ', units: units.density },
  lossPressure: { label: 'Druckverlust Δpᵥ', units: units.pressure },
  frictionFactor: { label: 'Darcy-Beiwert λ', units: units.number },
  kinematic: { label: 'Kinematische Viskosität ν', units: units.kinematicViscosity },
  dynamic: { label: 'Dynamische Viskosität μ', units: units.dynamicViscosity },
} satisfies Record<string, { label: string; units: Unit[] }>;

interface LocalCalculationDefinition {
  label: string;
  keys: readonly LocalInput[];
  formula: string;
  unit?: string;
  calculate: (values: Record<LocalInput, number>) => number;
  substitute: (values: Record<LocalInput, number>) => string;
}

const fmt = formatNumber;

function calculation(label: string, keys: readonly LocalInput[], formula: string, unit: string | undefined, calculate: LocalCalculationDefinition['calculate']): LocalCalculationDefinition {
  return { label, keys, formula, unit, calculate, substitute: (values) => keys.map((key) => {
    const entry = localInputs[key];
    const siUnit = entry.units.find((option) => option.factor === 1 && !('offset' in option))?.label;
    return `${entry.label} = ${fmt(values[key])}${siUnit && siUnit !== '–' ? ` ${siUnit}` : ''}`;
  }).join(' · ') };
}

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
  flow: calculation('Volumenstrom Q', ['velocity', 'area'], 'Q = v·A', 'm³/s', ({ velocity, area }) => velocity * area),
  massFlow: calculation('Massenstrom ṁ', ['density', 'flow'], 'ṁ = ρ·Q', 'kg/s', ({ density, flow }) => density * flow),
  area: calculation('Rohrquerschnitt A', ['diameter'], 'A = π·D²/4', 'm²', ({ diameter }) => Math.PI * diameter ** 2 / 4),
  pressure: calculation('Druckdifferenz Δp', ['outletPressure', 'inletPressure'], 'Δp = pₐ − pₑ', 'Pa', ({ outletPressure, inletPressure }) => outletPressure - inletPressure),
  elevation: calculation('Geodätischer Höhenunterschied Δz', ['head', 'pressureHead', 'dynamicHead'], 'Δz = Hₐ − Δp/(ρ·g) − H_dyn', 'm', ({ head, pressureHead, dynamicHead }) => head - pressureHead - dynamicHead),
  staticHead: calculation('Statische Förderhöhe Hstat', ['elevation', 'pressure', 'density'], 'H_stat = Δz + Δp/(ρ·g)', 'm', ({ elevation, pressure, density }) => elevation + pressure / (density * gravity)),
  dynamicHead: calculation('Dynamische Förderhöhe Hdyn', ['velocityHead', 'head'], 'H_dyn = ΔH_vel + Hᵥ', 'm', ({ velocityHead, head }) => velocityHead + head),
  lossPressure: calculation('Druckverlust Δpᵥ', ['density', 'head'], 'Δpᵥ = ρ·g·Hᵥ', 'Pa', ({ density, head }) => density * gravity * head),
  lossHead: calculation('Verlusthöhe Hᵥ', ['lossPressure', 'density'], 'Hᵥ = Δpᵥ/(ρ·g)', 'm', ({ lossPressure, density }) => lossPressure / (density * gravity)),
  length: calculation('Rohrleitungslänge L', ['head', 'diameter', 'frictionFactor', 'velocity'], 'L = 2·g·Hᵥ·D/(λ·v²)', 'm', ({ head, diameter, frictionFactor, velocity }) => 2 * gravity * head * diameter / (frictionFactor * velocity ** 2)),
  coefficient: calculation('Quadratischer Widerstand K', ['head', 'flow'], 'K = Hᵥ/Q²', 'm/(m³/s)²', ({ head, flow }) => head / flow ** 2),
  reynolds: calculation('Reynolds-Zahl Re', ['velocity', 'diameter', 'kinematic'], 'Re = v·D/ν', undefined, ({ velocity, diameter, kinematic }) => velocity * diameter / kinematic),
  dynamic: calculation('Dynamische Viskosität μ', ['kinematic', 'density'], 'μ = ν·ρ', 'Pa·s', ({ kinematic, density }) => kinematic * density),
  kinematic: calculation('Kinematische Viskosität ν', ['dynamic', 'density'], 'ν = μ/ρ', 'm²/s', ({ dynamic, density }) => dynamic / density),
  density: calculation('Dichte ρ', ['massFlow', 'flow'], 'ρ = ṁ/Q', 'kg/m³', ({ massFlow, flow }) => massFlow / flow),
  power: calculation('Hydraulische Leistung', ['density', 'flow', 'head'], 'P_hyd = ρ·g·Q·H', 'W', ({ density, flow, head }) => density * gravity * flow * head),
} satisfies Record<string, LocalCalculationDefinition>;

export function solveLocal(target: LocalTarget, values: LocalValues) {
  const definition: LocalCalculationDefinition = localCalculations[target];
  const missing = definition.keys.filter((key) => values[key] === undefined);
  if (missing.length > 0) return { missing };

  const invalid = definition.keys.filter((key) => {
    const value = values[key]!;
    const signed = ['elevation', 'inletPressure', 'outletPressure', 'pressure', 'pressureHead', 'velocityHead', 'dynamicHead'].includes(key) || (key === 'head' && target === 'elevation');
    const allowZero = ['head', 'lossPressure'].includes(key) || (key === 'flow' && !['diameter', 'coefficient', 'density'].includes(target))
      || (key === 'velocity' && ['flow', 'reynolds'].includes(target));
    return !Number.isFinite(value) || (!signed && (value < 0 || (!allowZero && value === 0)));
  });
  if (invalid.length > 0) return { invalid };

  const complete = values as Record<LocalInput, number>;
  const value = definition.calculate(complete);
  if (!Number.isFinite(value)) return { invalid: definition.keys };

  return { value, substitution: definition.substitute(complete), formula: definition.formula, unit: definition.unit };
}
