import type { LossKind } from './model';

export function FlowArrow({ x = 0, y = 0 }: { x?: number; y?: number }) {
  return <path className="tech-flow" d="M0 0h24m-7-5 7 5-7 5" transform={'translate(' + x + ' ' + y + ')'} />;
}

export function PumpSymbol({ x, y }: { x: number; y: number }) {
  return <g transform={'translate(' + x + ' ' + y + ')'}>
    <circle r="17" /><path d="M-9-7 10 0-9 7ZM-9 17l-5 7h28l-5-7" />
  </g>;
}

export function TankSymbol({ x, y, closed, right = false }: { x: number; y: number; closed: boolean; right?: boolean }) {
  return <g transform={'translate(' + x + ' ' + y + ')'}>
    <path className="tech-water" d="M-25 0h50v24h-50Z" />
    <path d={closed ? 'M-25-22h50v46h-50Z' : 'M-25-12v36h50v-36'} />
    <path className="tech-flow" d="M-24 0h48" />
    <path d={right ? 'M-34 12h9' : 'M25 12h9'} />
  </g>;
}

const aliases = { 'elbow-crane': 'elbow-long-radius', 'elbow-darby': 'elbow-long-radius', 'elbow-threaded': 'elbow-90',
  'tee-threaded': 'tee-run', 'check-lift': 'check-valve', 'entrance-rounded': 'entrance', 'expansion-crane': 'diffuser',
  'gate-open': 'gate', 'ball-full': 'ball-valve', 'globe-open': 'stop-valve', 'check-swing': 'check-valve', strainer: 'filter',
  'elbow-45-crane': 'elbow-45', 'elbow-90-crane': 'elbow-90', 'tee-run-crane': 'tee-run', 'tee-branch-crane': 'tee-branch',
  'butterfly-open': 'butterfly-valve' } as const;

const fittings: Record<Exclude<LossKind, keyof typeof aliases>, string> = {
  straight: 'M1 8h26',
  entrance: 'M1 2v12m3-6h23m-18-4-5 4 5 4',
  exit: 'M1 8h23m3-6v12m-9-10 6 4-6 4',
  'elbow-90': 'M2 13h13V3h11',
  'elbow-45': 'M2 13h11l8-9h5',
  'elbow-long-radius': 'M2 13h8q7 0 7-6V3h9',
  'tee-run': 'M2 11h24M14 11V3',
  'tee-branch': 'M2 11h24M14 11V3m-3 3 3-3 3 3',
  gate: 'M1 8h4m18 0h4M5 3v10L23 3v10ZM14 8V1h5',
  'stop-valve': 'M1 8h4m18 0h4M5 3v10L23 3v10ZM14 8V1',
  'ball-valve': 'M1 8h7m12 0h7M20 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-12 0h12',
  'check-valve': 'M1 8h6m14 0h6M7 3v10l12-5Zm13-6v12',
  'butterfly-valve': 'M1 8h7m12 0h7M20 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-10 4 8-8',
  'control-valve': 'M1 8h4m18 0h4M5 3v10L23 3v10ZM14 8V1h4',
  expansion: 'M1 6h8v-4h18M1 10h8v4h18',
  contraction: 'M1 2h18v4h8M1 14h18v-4h8',
  'contraction-crane': 'M1 2h18v4h8M1 14h18v-4h8',
  diffuser: 'M1 6h6l14-4h6M1 10h6l14 4h6',
  venturi: 'M1 2h5l7 4h4l7-4h3M1 14h5l7-4h4l7 4h3',
  nozzle: 'M1 2h7l13 4h6M1 14h7l13-4h6',
  equipment: 'M1 8h5m16 0h5M6 2h16v12H6ZM8 11l4-6 4 6 4-6',
  filter: 'M1 8h5m16 0h5M6 8l8-7 8 7-8 7ZM10 5l8 6m-8 0 8-6',
  custom: 'M1 8h8m10 0h8M9 4h10v8H9Z',
};

export function FittingShape({ kind, x = 0, y = 0 }: { kind: LossKind; x?: number; y?: number }) {
  const symbol = kind in aliases ? aliases[kind as keyof typeof aliases] : kind as keyof typeof fittings;
  return <path d={fittings[symbol]} transform={'translate(' + x + ' ' + y + ')'} />;
}

export function FittingSymbol({ kind }: { kind: LossKind }) {
  return <svg className="technical-svg" viewBox="0 0 28 16" aria-hidden="true"><FittingShape kind={kind} /></svg>;
}
