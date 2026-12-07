import type { FrictionCorrelation, PressureReference } from './model';
import { gravity } from './units';

export const LAMINAR_LIMIT = 2320;
export const TURBULENT_LIMIT = 4000;
export const standardWaterDensity = 1000;
export const cvPerKv = 1.156;
export const craneRoughness = 0.0457e-3;

export function absolutePressure(value: number, reference: PressureReference, atmosphericPressure: number) {
  return reference === 'gauge' ? value + atmosphericPressure : value;
}

export function pressureFromAbsolute(value: number, reference: PressureReference, atmosphericPressure: number) {
  return reference === 'gauge' ? value - atmosphericPressure : value;
}

export function circularArea(diameter: number) {
  return Math.PI * diameter ** 2 / 4;
}

export function colebrookFrictionFactor(reynolds: number, relativeRoughness: number) {
  if (!(Number.isFinite(reynolds) && reynolds > 0) || !(Number.isFinite(relativeRoughness) && relativeRoughness >= 0) || relativeRoughness >= 1) return NaN;
  const roughnessTerm = relativeRoughness / 3.7;
  const reynoldsTerm = 2.51 / reynolds;
  const residual = (x: number) => x + 2 * Math.log10(roughnessTerm + reynoldsTerm * x);

  // Colebrook is monotonic in x = 1/√λ, so a bracketed solve cannot diverge.
  let lower = 0;
  let upper = 1;
  while (residual(upper) < 0 && upper < 1024) upper *= 2;
  if (residual(upper) < 0) return NaN;

  for (let iteration = 0; iteration < 60; iteration += 1) {
    const middle = (lower + upper) / 2;
    if (residual(middle) < 0) lower = middle;
    else upper = middle;
  }

  return (2 / (lower + upper)) ** 2;
}

export const flowVelocity = (flow: number, area: number) => flow / area;
export const reynoldsNumber = (velocity: number, diameter: number, kinematicViscosity: number) => velocity * diameter / kinematicViscosity;
export const velocityHead = (velocity: number) => velocity ** 2 / (2 * gravity);
export const massFlowRate = (density: number, flow: number) => density * flow;
export const hydraulicPower = (density: number, flow: number, head: number) => density * gravity * flow * head;

export function valvePressureDrop(flow: number, density: number, coefficient: number, method: 'kv' | 'cv') {
  const kv = method === 'cv' ? coefficient / cvPerKv : coefficient;
  return 1e5 * (density / standardWaterDensity) * (3600 * flow / kv) ** 2;
}

export function pressureDropAtFlow(flow: number, referenceFlow: number, referencePressure: number) {
  return referencePressure * (flow / referenceFlow) ** 2;
}

export function craneFriction(diameter: number) {
  return (-2 * Math.log10(craneRoughness / (3.7 * diameter))) ** -2;
}

export function hooperTurbulentZeta(coefficient: number, diameter: number) {
  return coefficient * (1 + 0.0254 / diameter);
}

export function darbyTurbulentZeta(coefficient: number, sizeCoefficient: number, nominalSizeInches: number) {
  return coefficient * (1 + sizeCoefficient / nominalSizeInches ** 0.3);
}

export function contractionZeta(inletArea: number, outletArea: number, angleRadians: number) {
  const areaChange = 1 - outletArea / inletArea;
  const halfAngleSine = Math.sin(angleRadians / 2);
  return areaChange * (angleRadians <= Math.PI / 4 ? 0.8 * halfAngleSine : 0.5 * Math.sqrt(halfAngleSine));
}

export function fittingHeadWithLaminarTerm(velocity: number, diameter: number, kinematicViscosity: number, laminar: number, turbulent: number) {
  // The K₁/Re term in the head loss has a finite linear limit at zero flow.
  return turbulent * velocityHead(velocity) + laminar * kinematicViscosity * velocity / (2 * gravity * diameter);
}

function turbulentFriction(reynolds: number, relativeRoughness: number, method: FrictionCorrelation) {
  if (method === 'haaland') return (-1.8 * Math.log10((relativeRoughness / 3.7) ** 1.11 + 6.9 / reynolds)) ** -2;
  if (method === 'swamee-jain') return 0.25 / Math.log10(relativeRoughness / 3.7 + 5.74 / reynolds ** 0.9) ** 2;
  return colebrookFrictionFactor(reynolds, relativeRoughness);
}

export function darcyFrictionFactor(reynolds: number, relativeRoughness: number, method: FrictionCorrelation = 'colebrook'): number | null {
  if (!Number.isFinite(reynolds) || reynolds < 0 || !Number.isFinite(relativeRoughness) || relativeRoughness < 0 || relativeRoughness >= 1) return NaN;
  if (reynolds === 0) return null;
  if (method === 'churchill' && reynolds >= 1) {
    const viscous = (8 / reynolds) ** 12;
    const a = (-2.457 * Math.log((7 / reynolds) ** 0.9 + 0.27 * relativeRoughness)) ** 16;
    const b = (37530 / reynolds) ** 16;
    return 8 * (viscous + (a + b) ** -1.5) ** (1 / 12);
  }
  if (reynolds <= LAMINAR_LIMIT) return 64 / reynolds;
  if (reynolds >= TURBULENT_LIMIT) return turbulentFriction(reynolds, relativeRoughness, method);

  const fraction = (reynolds - LAMINAR_LIMIT) / (TURBULENT_LIMIT - LAMINAR_LIMIT);
  const laminar = 64 / LAMINAR_LIMIT;
  const turbulent = turbulentFriction(TURBULENT_LIMIT, relativeRoughness, method);
  return laminar + fraction * (turbulent - laminar);
}
