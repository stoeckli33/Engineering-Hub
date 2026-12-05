import { eulerHead, finite, velocityTriangle } from './specialHydraulics';

export type TriangleMethod = 'components' | 'alpha' | 'beta';
export interface ImpellerStation {
  diameter?: number;
  tangential?: number;
  meridional?: number;
  alpha?: number;
  beta?: number;
}

export function impellerStation(omega: number | undefined, station: ImpellerStation, method: TriangleMethod) {
  const { diameter, meridional } = station;
  let tangential = station.tangential;
  let invalid = (omega !== undefined && (!finite(omega) || omega < 0))
    || (diameter !== undefined && (!finite(diameter) || diameter <= 0))
    || (meridional !== undefined && (!finite(meridional) || meridional < 0));
  if (method !== 'components') {
    const angle = station[method];
    tangential = undefined;
    if (angle !== undefined && (!finite(angle) || angle <= 0 || angle >= Math.PI)) invalid = true;
    if (!invalid && finite(angle) && finite(meridional) && meridional > 0 && finite(omega) && finite(diameter)) {
      const component = Math.abs(angle - Math.PI / 2) <= Number.EPSILON * 4 ? 0 : meridional / Math.tan(angle);
      tangential = method === 'alpha' ? component : omega * (diameter / 2) - component;
    }
  }
  if (tangential !== undefined && !finite(tangential)) invalid = true;
  const triangle = invalid ? undefined : velocityTriangle(omega, diameter, tangential, meridional);
  const forEuler = invalid ? undefined : triangle ?? velocityTriangle(omega, diameter, tangential, 0);
  return { triangle, forEuler, invalid };
}

export function calculateImpeller(omega: number | undefined, inlet: ImpellerStation, outlet: ImpellerStation, method: TriangleMethod) {
  const a = impellerStation(omega, inlet, method);
  const b = impellerStation(omega, outlet, method);
  return { inlet: a, outlet: b, invalid: a.invalid || b.invalid, head: eulerHead(a.forEuler, b.forEuler) };
}

export function trianglePlot(data: NonNullable<ReturnType<typeof velocityTriangle>>) {
  const left = Math.min(0, data.rim, data.tangential);
  const right = Math.max(0, data.rim, data.tangential);
  const top = Math.max(0, data.meridional);
  const bottom = Math.min(0, data.meridional);
  const width = right - left;
  const height = top - bottom;
  const measure = width === 0 && height === 0 ? 1 : Math.min(164 / width, 90 / height, Number.MAX_VALUE);
  const spanX = (right - left) * measure;
  const spanY = (top - bottom) * measure;
  const x = (speed: number) => 116 - spanX / 2 + (speed - left) * measure;
  const y = (speed: number) => 61 - spanY / 2 + (top - speed) * measure;
  return { origin: { x: x(0), y: y(0) }, rim: { x: x(data.rim), y: y(0) }, tip: { x: x(data.tangential), y: y(data.meridional) }, measure };
}
