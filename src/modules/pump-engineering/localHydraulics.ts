import { formatNumber, gravity } from './units';
import type { Unit } from './units';
import { units } from './units';
import { circularArea, flowVelocity, hydraulicPower, massFlowRate, reynoldsNumber } from './hydraulicPrimitives';

export type LocalTarget = keyof typeof localCalculations;
export type LocalInput = keyof typeof localInputs;
export type LocalValues = Partial<Record<LocalInput, number>>;

export const localInputs = {
  flow: { name: 'Volumenstrom', symbol: 'Q', units: units.flow },
  diameter: { name: 'Rohrinnendurchmesser', symbol: 'D', units: units.length },
  velocity: { name: 'Strömungsgeschwindigkeit', symbol: 'v', units: units.velocity },
  length: { name: 'Rohrlänge', symbol: 'L', units: units.length },
  head: { name: 'Verlusthöhe', symbol: 'Hᵥ', units: units.length },
  massFlow: { name: 'Massenstrom', symbol: 'ṁ', units: units.massFlow },
  area: { name: 'Querschnitt', symbol: 'A', units: units.area },
  pressure: { name: 'Druckdifferenz', symbol: 'Δp', units: units.pressure },
  inletPressure: { name: 'Eintrittsdruck', symbol: 'pₑ', units: units.pressure },
  outletPressure: { name: 'Austrittsdruck', symbol: 'pₐ', units: units.pressure },
  pressureHead: { name: 'Druckhöhenanteil', symbol: 'ΔH_p', units: units.length },
  dynamicHead: { name: 'Dynamische Förderhöhe', symbol: 'H_dyn', units: units.length },
  elevation: { name: 'Geodätischer Höhenunterschied', symbol: 'Δz', units: units.length },
  velocityHead: { name: 'Geschwindigkeitshöhendifferenz', symbol: 'ΔH_vel', units: units.length },
  density: { name: 'Dichte', symbol: 'ρ', units: units.density },
  lossPressure: { name: 'Druckverlust', symbol: 'Δpᵥ', units: units.pressure },
  frictionFactor: { name: 'Darcy-Beiwert', symbol: 'λ', units: units.number },
  kinematic: { name: 'Kinematische Viskosität', symbol: 'ν', units: units.kinematicViscosity },
  dynamic: { name: 'Dynamische Viskosität', symbol: 'μ', units: units.dynamicViscosity },
} satisfies Record<string, { name: string; symbol: string; units: Unit[] }>;

interface LocalCalculationDefinition {
  label: string;
  keys: readonly LocalInput[];
  formula: string;
  unit?: string;
  calculate: (values: Record<LocalInput, number>) => number;
}

export function localParameter(target: LocalTarget, key: LocalInput) {
  if (key === 'head' && (target === 'power' || target === 'elevation')) {
    return { name: 'Anlagenförderhöhe', symbol: target === 'power' ? 'H' : 'Hₐ', units: units.length };
  }
  return localInputs[key];
}

function calculation(label: string, keys: readonly LocalInput[], formula: string, unit: string | undefined, calculate: LocalCalculationDefinition['calculate']): LocalCalculationDefinition {
  return { label, keys, formula, unit, calculate };
}

export function localSiUnit(options: Unit[]) {
  return options.find((option) => option.factor === 1 && !('offset' in option))?.label ?? '–';
}

export const localCalculations = {
  velocity: {
    label: 'Strömungsgeschwindigkeit v', keys: ['flow', 'diameter'], formula: 'v = 4·Q/(π·D²)', unit: 'm/s',
    calculate: ({ flow, diameter }) => flowVelocity(flow, circularArea(diameter)),
  },
  diameter: {
    label: 'Rohrinnendurchmesser D', keys: ['flow', 'velocity'], formula: 'D = √(4·Q/(π·v))', unit: 'm',
    calculate: ({ flow, velocity }) => Math.sqrt(4 * flow / (Math.PI * velocity)),
  },
  friction: {
    label: 'Darcy-Rohrreibungsbeiwert λ', keys: ['head', 'diameter', 'length', 'velocity'], formula: 'λ = 2·g·Hᵥ·D/(L·v²)',
    calculate: ({ head, diameter, length, velocity }) => 2 * gravity * head * diameter / (length * velocity ** 2),
  },
  zeta: {
    label: 'Einzelverlustbeiwert ζ', keys: ['head', 'velocity'], formula: 'ζ = 2·g·Hᵥ/v²',
    calculate: ({ head, velocity }) => 2 * gravity * head / velocity ** 2,
  },
  flow: calculation('Volumenstrom Q', ['velocity', 'area'], 'Q = v·A', 'm³/s', ({ velocity, area }) => velocity * area),
  massFlow: calculation('Massenstrom ṁ', ['density', 'flow'], 'ṁ = ρ·Q', 'kg/s', ({ density, flow }) => massFlowRate(density, flow)),
  area: calculation('Rohrquerschnitt A', ['diameter'], 'A = π·D²/4', 'm²', ({ diameter }) => circularArea(diameter)),
  pressure: calculation('Druckdifferenz Δp', ['outletPressure', 'inletPressure'], 'Δp = pₐ − pₑ', 'Pa', ({ outletPressure, inletPressure }) => outletPressure - inletPressure),
  elevation: calculation('Geodätischer Höhenunterschied Δz', ['head', 'pressureHead', 'dynamicHead'], 'Δz = Hₐ − ΔH_p − H_dyn', 'm', ({ head, pressureHead, dynamicHead }) => head - pressureHead - dynamicHead),
  staticHead: calculation('Statische Förderhöhe Hstat', ['elevation', 'pressure', 'density'], 'H_stat = Δz + Δp/(ρ·g)', 'm', ({ elevation, pressure, density }) => elevation + pressure / (density * gravity)),
  dynamicHead: calculation('Dynamische Förderhöhe Hdyn', ['velocityHead', 'head'], 'H_dyn = ΔH_vel + Hᵥ', 'm', ({ velocityHead, head }) => velocityHead + head),
  lossPressure: calculation('Druckverlust Δpᵥ', ['density', 'head'], 'Δpᵥ = ρ·g·Hᵥ', 'Pa', ({ density, head }) => density * gravity * head),
  lossHead: calculation('Verlusthöhe Hᵥ', ['lossPressure', 'density'], 'Hᵥ = Δpᵥ/(ρ·g)', 'm', ({ lossPressure, density }) => lossPressure / (density * gravity)),
  length: calculation('Rohrleitungslänge L', ['head', 'diameter', 'frictionFactor', 'velocity'], 'L = 2·g·Hᵥ·D/(λ·v²)', 'm', ({ head, diameter, frictionFactor, velocity }) => 2 * gravity * head * diameter / (frictionFactor * velocity ** 2)),
  coefficient: calculation('Quadratischer Widerstand K', ['head', 'flow'], 'K = Hᵥ/Q²', 'm/(m³/s)²', ({ head, flow }) => head / flow ** 2),
  reynolds: calculation('Reynolds-Zahl Re', ['velocity', 'diameter', 'kinematic'], 'Re = v·D/ν', undefined, ({ velocity, diameter, kinematic }) => reynoldsNumber(velocity, diameter, kinematic)),
  dynamic: calculation('Dynamische Viskosität μ', ['kinematic', 'density'], 'μ = ν·ρ', 'Pa·s', ({ kinematic, density }) => kinematic * density),
  kinematic: calculation('Kinematische Viskosität ν', ['dynamic', 'density'], 'ν = μ/ρ', 'm²/s', ({ dynamic, density }) => dynamic / density),
  density: calculation('Dichte ρ', ['massFlow', 'flow'], 'ρ = ṁ/Q', 'kg/m³', ({ massFlow, flow }) => massFlow / flow),
  power: calculation('Hydraulische Leistung', ['density', 'flow', 'head'], 'P_hyd = ρ·g·Q·H', 'W', ({ density, flow, head }) => hydraulicPower(density, flow, head)),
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

  const constants = new Map([['g', `(${gravity} m/s²)`]]);
  for (const key of definition.keys) {
    const { symbol, units: choices } = localParameter(target, key);
    const unit = localSiUnit(choices);
    constants.set(symbol, `(${formatNumber(complete[key])}${unit === '–' ? '' : ' ' + unit})`);
  }
  const rightSide = definition.formula.split(' = ')[1];
  const substitution = rightSide.replace(/[\p{L}\p{M}Δₐₑᵥ_]+/gu, (symbol) => constants.get(symbol) ?? symbol);
  return { value, substitution, formula: definition.formula, unit: definition.unit };
}
