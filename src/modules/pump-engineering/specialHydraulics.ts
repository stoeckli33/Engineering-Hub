import { solveLocal } from './localHydraulics';
import { gravity } from './units';

type Scalar = number | undefined;
export const finite = (value: Scalar): value is number => value !== undefined && Number.isFinite(value);
const positive = (value: Scalar): value is number => finite(value) && value > 0;
const nonnegative = (value: Scalar): value is number => finite(value) && value >= 0;
const efficiency = (value: Scalar): value is number => positive(value) && value <= 1;

export function pumpPower(density: Scalar, flow: Scalar, head: Scalar, pumpEfficiency?: number, driveEfficiency?: number, seconds?: number) {
  const hydraulic = solveLocal('power', { density, flow, head }).value;
  if (hydraulic === undefined || (pumpEfficiency !== undefined && !efficiency(pumpEfficiency))
    || (driveEfficiency !== undefined && !efficiency(driveEfficiency)) || (seconds !== undefined && !nonnegative(seconds))) return;

  const shaft = pumpEfficiency === undefined ? undefined : hydraulic / pumpEfficiency;
  const electrical = shaft === undefined || driveEfficiency === undefined ? undefined : shaft / driveEfficiency;
  const energy = electrical === undefined || seconds === undefined ? undefined : electrical * seconds;
  if ([shaft, electrical, energy].some((value) => value !== undefined && !finite(value))) return;
  return { hydraulic, shaft, electrical, energy };
}

export function affinity(speed1: Scalar, speed2: Scalar, flow: Scalar, head: Scalar, power?: number) {
  if (!positive(speed1) || !positive(speed2) || !nonnegative(flow) || !nonnegative(head) || (power !== undefined && !nonnegative(power))) return;
  const ratio = speed2 / speed1;
  const result = { flow: flow * ratio, head: head * ratio ** 2, power: power === undefined ? undefined : power * ratio ** 3 };
  return Object.values(result).every((value) => value === undefined || finite(value)) ? result : undefined;
}

export function npsh(density: Scalar, pressure: Scalar, vapour: Scalar, velocity: Scalar, elevation: Scalar, loss: Scalar, required?: number) {
  if (!positive(density) || !positive(pressure) || !nonnegative(vapour) || !nonnegative(velocity) || !finite(elevation) || !nonnegative(loss)
    || (required !== undefined && !nonnegative(required))) return;
  const available = (pressure - vapour) / (density * gravity) + velocity ** 2 / (2 * gravity) + elevation - loss;
  return finite(available) ? { available, margin: required === undefined ? undefined : available - required } : undefined;
}

export function pressureAtHead(total: Scalar, density: Scalar, velocity: Scalar, elevation: Scalar, atmosphere: Scalar) {
  if (!finite(total) || !positive(density) || !nonnegative(velocity) || !finite(elevation) || !positive(atmosphere)) return;
  const dynamic = density * velocity ** 2 / 2;
  const absolute = density * gravity * (total - elevation) - dynamic;
  const relative = absolute - atmosphere;
  return [absolute, relative, dynamic].every(finite) ? { absolute, relative, dynamic } : undefined;
}

export function headAtPressure(absolute: Scalar, density: Scalar, velocity: Scalar, elevation: Scalar) {
  if (!nonnegative(absolute) || !positive(density) || !nonnegative(velocity) || !finite(elevation)) return;
  const head = absolute / (density * gravity) + velocity ** 2 / (2 * gravity) + elevation;
  return finite(head) ? head : undefined;
}

export function velocityTriangle(omega: Scalar, diameter: Scalar, tangential: Scalar, meridional: Scalar) {
  if (!nonnegative(omega) || !positive(diameter) || !finite(tangential) || !finite(meridional)) return;
  const rim = omega * diameter / 2;
  const relativeTangential = tangential - rim;
  const absolute = Math.hypot(tangential, meridional);
  const relative = Math.hypot(relativeTangential, meridional);
  return [rim, absolute, relative].every(finite) ? { rim, tangential, meridional, relativeTangential, absolute, relative } : undefined;
}

export function eulerHead(inlet: ReturnType<typeof velocityTriangle>, outlet: ReturnType<typeof velocityTriangle>) {
  if (!inlet || !outlet) return;
  const head = (outlet.rim * outlet.tangential - inlet.rim * inlet.tangential) / gravity;
  return finite(head) ? head : undefined;
}

export function mixture(liquid: Scalar, solid: Scalar, volumeFraction: Scalar) {
  if (!positive(liquid) || !positive(solid) || !nonnegative(volumeFraction) || volumeFraction > 1) return;
  const density = (1 - volumeFraction) * liquid + volumeFraction * solid;
  return positive(density) ? { density, massFraction: volumeFraction * solid / density } : undefined;
}

export function waterHammer(density: Scalar, waveSpeed: Scalar, speedDrop: Scalar, length: Scalar, closure?: number) {
  if (!positive(density) || !positive(waveSpeed) || !finite(speedDrop) || !positive(length) || (closure !== undefined && !nonnegative(closure))) return;
  const change = density * waveSpeed * speedDrop;
  const reflectionTime = 2 * length / waveSpeed;
  return [change, reflectionTime].every(finite) ? { change, reflectionTime, rapid: closure === undefined ? undefined : closure <= reflectionTime } : undefined;
}
