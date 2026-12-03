import type { Boundary, HydraulicProject, LossElement, PipeSegment } from './model';
import type { ParallelBranch } from './parallel';

export const exerciseSource = 'TU Graz, Berechnungen, Beispiele und Lösungen';
const water = { name: 'Wasser', density: 1000, viscosityKind: 'kinematic', viscosity: 1e-6, atmosphericPressure: 100000 } as const;
export const tank = (elevation: number): Boundary => ({ kind: 'open-tank', elevation, pressureReference: 'gauge' });

export function exercisePipe(id: string, diameter: number, length: number, factor: number, fittings: LossElement[] = []): PipeSegment {
  return { id, name: id, enabled: true, side: 'discharge', startNode: '', endNode: '', material: '', diameter, length, frictionMode: 'manual', frictionFactor: factor, fittings };
}

const fitting = (id: string, value: number, extra: Partial<LossElement> = {}): LossElement => ({
  id, name: id, value, kind: 'custom', method: 'zeta', enabled: true, count: 1, reference: 'pipe', source: exerciseSource, ...extra,
});

function project(name: string, flow: number, outlet: Boundary, extra: Partial<HydraulicProject> = {}): HydraulicProject {
  return { name, flow, inlet: tank(0), outlet, layout: 'open-path', fluid: { ...water }, pipes: [], resistance: { mode: 'sections', points: [] }, target: 'head', ...extra };
}

interface Exercise {
  id: number;
  title: string;
  part: string;
  priority: 'A' | 'B' | 'C';
  pages: string;
  given: string;
  expected: number;
  tolerance: number;
  approximate?: boolean;
  create: () => HydraulicProject;
}

export const exerciseProjects: readonly Exercise[] = [
  { id: 1, title: 'Kleinprüfstand', part: '1 · Förderhöhe', priority: 'A', pages: '21, 59', given: 'Q = 22 l/s, Venturi 4120 mm², Leitung 248 cm², ηD = 0.825, Krümmer-K = 510 in SI.', expected: 0.49, tolerance: 0.005,
    create: () => project('Übung 1 · Kleinprüfstand', 0.022, tank(0), { layout: 'closed-loop', pipes: [exercisePipe('Kühlkreislauf', Math.sqrt(4 * 0.0248 / Math.PI), 0, 0,
      [fitting('Diffusor', 0.825, { kind: 'diffuser', method: 'diffuser', reference: 'area', referenceSize: 0.00412, outletArea: 0.0248 }), fitting('Vier Krümmer', 510, { method: 'coefficient' })])] }) },
  { id: 3, title: 'Heizungsumwälzpumpe', part: '1 · Anlagenanteil', priority: 'C', pages: '25, 64', given: 'K = 290000 m/(m³/s)². Q aus der Wärmebilanz bei 8000 m², 90 W/m², cp = 4200 J/(kg·K) und 25 K.', expected: 13.64, tolerance: 0.02,
    create: () => project('Übung 3 · Heizung', 8000 * 90 / (1000 * 4200 * 25), tank(0), { layout: 'closed-loop', resistance: { mode: 'quadratic', coefficient: 290000, points: [] } }) },
  { id: 4, title: 'Pumpstation', part: '1 · Anlagenanteil bei 100 m³/h', priority: 'C', pages: '27, 67', given: 'Δz = 45 m, 900 m × 150 mm und 180 m × 100 mm, λ = 0.04, ζA = 1, Saugzuschlag 5 %.', expected: 125.6, tolerance: 0.08,
    create: () => project('Übung 4 · Pumpstation', 100 / 3600, tank(45), { pipes: [exercisePipe('Zwischenleitung', 0.15, 900, 0.04), exercisePipe('Druckleitung', 0.1, 180, 0.04, [fitting('Austritt', 1, { kind: 'exit' })])], resistance: { mode: 'sections', points: [], suctionPercent: 5 } }) },
  { id: 5, title: 'Kondensatpumpe', part: '1 · Anlagenanteil', priority: 'C', pages: '29, 69', given: 'Q = 15 m³/h, 0.2 mWS abs. und 9 barg, Δz = 6.7 m, 50 m × 50 mm, acht Bögen, Saugverluste 30 %.', expected: 116, tolerance: 0.5,
    create: () => project('Übung 5 · Kondensatpumpe', 15 / 3600, { kind: 'closed-tank', elevation: 15, pressureReference: 'gauge', pressure: 900000 }, {
      inlet: { kind: 'closed-tank', elevation: 8.3, pressureReference: 'absolute', pressure: 1962 },
      pipes: [exercisePipe('Druckleitung', 0.05, 50, 0.022, [fitting('Krümmer', 0.3, { count: 8 }), fitting('Austritt', 1, { kind: 'exit' })])], resistance: { mode: 'sections', points: [], suctionPercent: 30 },
    }) },
  { id: 6, title: 'Bewässerungsanlage', part: '1 · Anlagenanteil bei 100 m³/h', priority: 'C', pages: '32, 72', given: 'Δz = 0, K = 0.0068 m/(m³/h)².', expected: 68, tolerance: 0.005,
    create: () => project('Übung 6 · Bewässerungsanlage', 100 / 3600, tank(0), { resistance: { mode: 'quadratic', coefficient: 0.0068 * 3600 ** 2, points: [] } }) },
  { id: 7, title: 'Wasserspeicher', part: 'Anlagenanteil bei Δz = 0', priority: 'C', pages: '34, 74', given: 'Q = 100 m³/h, 91.43 m × 125 mm, λ = 0.035, ζA = 1.', expected: 6.95, tolerance: 0.02,
    create: () => project('Übung 7 · Wasserspeicher', 100 / 3600, tank(0), { pipes: [exercisePipe('Füllleitung', 0.125, 91.43, 0.035, [fitting('Austritt', 1, { kind: 'exit' })])] }) },
  { id: 8, title: 'Pumpenauslegung', part: '1 · Förderhöhe', priority: 'A', pages: '36, 77', given: 'ρ = 900 kg/m³, Q = 2322 m³/h, Höhen 21 und 32 m, Behälterüberdruck 9 bar, Verluste vernachlässigt.', expected: 112.94, tolerance: 0.01,
    create: () => project('Übung 8 · Pumpenauslegung', 2322 / 3600, { kind: 'closed-tank', elevation: 32, pressureReference: 'gauge', pressure: 900000 }, { inlet: tank(21), fluid: { ...water, name: 'Fördermedium', density: 900 } }) },
  { id: 12, title: 'Trinkwasseranlage', part: '1 · Anlagenanteil am grafisch bestimmten Q', priority: 'C', pages: '43, 84', given: 'Q = 2070 m³/h, Δz = 18 m, 3500 m × 430 mm, λ = 0.0165 aus Diagramm.', expected: 126.25, tolerance: 0.25, approximate: true,
    create: () => project('Übung 12 · Trinkwasseranlage', 2070 / 3600, tank(18), { pipes: [exercisePipe('Transportleitung', 0.43, 3500, 0.0165, [fitting('Austritt', 1, { kind: 'exit' })])] }) },
  { id: 14, title: 'Kesselspeisepumpe', part: '1 · Anlagenanteil', priority: 'C', pages: '48, 88', given: 'Q = 400 m³/h, ρ = 800 kg/m³, Δz = 7 m, 1 barg, 9 m × 175 mm, λ = 0.038, ζE = 0.1 und ζA = 1.', expected: 23.06, tolerance: 0.02,
    create: () => project('Übung 14 · Kesselspeisepumpe', 400 / 3600, { kind: 'closed-tank', elevation: 7, pressureReference: 'gauge', pressure: 100000 }, { fluid: { ...water, name: 'Fördermedium', density: 800, viscosity: 1.9e-6 }, pipes: [exercisePipe('Leitungsabschnitte zusammen', 0.175, 9, 0.038, [fitting('Eintritt', 0.1), fitting('Austritt', 1, { kind: 'exit' })])] }) },
  { id: 17, title: 'Bypassregelung', part: '1 · Anlagenanteil bei 1000 m³/h', priority: 'C', pages: '52, 94', given: 'Statische Höhe 100 m, K = 264.5 m/(m³/s)².', expected: 120.41, tolerance: 0.01,
    create: () => project('Übung 17 · Bypass geschlossen', 1000 / 3600, tank(100), { resistance: { mode: 'quadratic', coefficient: 264.5, points: [] } }) },
  { id: 18, title: 'Zahnradpumpe', part: '1 · Anlagenkennlinie am grafisch abgelesenen Q', priority: 'A', pages: '54–55, 97–98', given: 'Q = 16.4 l/min, ρ = 900 kg/m³, ν = 200 mm²/s, 25 m × 20 mm, Δz = 3 m, 10 barg.', expected: 150, tolerance: 2, approximate: true,
    create: () => project('Übung 18 · Zahnradpumpe', 16.4 / 60000, { kind: 'closed-tank', elevation: 4, pressureReference: 'gauge', pressure: 1e6 }, { inlet: tank(1), fluid: { ...water, name: 'Viskoses Öl', density: 900, viscosity: 200e-6 }, pipes: [{ ...exercisePipe('Öldruckleitung', 0.02, 25, 0), frictionMode: 'auto', roughness: 0.0001 }] }) },
  { id: 19, title: 'Drei Verbraucher', part: 'Anlagenanteil · Leitung 4 bei 10 l/s', priority: 'B', pages: '56, 100', given: 'Δz = 47 m, 35 m × 50 mm, λ = 0.023, ζArmatur = 0.2 und Austrittsgeschwindigkeit.', expected: 69.87, tolerance: 0.01,
    create: () => project('Übung 19 · Leitung 4', 0.01, { kind: 'free-jet', elevation: 52, pressureReference: 'gauge', area: Math.PI * 0.05 ** 2 / 4 }, { inlet: tank(5), pipes: [exercisePipe('Leitung 4', 0.05, 35, 0.023, [fitting('Armatur', 0.2)])] }) },
];

export function exercise11() {
  return project('Übung 11 · Trinkwassertransportleitung', 200 / 3600, tank(-160), { fluid: { ...water, viscosity: 1.3e-6 },
    pipes: [{ ...exercisePipe('Transportleitung', 0.15, 5000, 0), frictionMode: 'auto', roughness: 0 }] });
}

export function exercise2() {
  const main = project('Übung 2 · Wasserversorgung', 101 / 3600, tank(0), { inlet: tank(2), pipes: [exercisePipe('Saugrohr', 0.15, 14, 0.036), exercisePipe('Hauptleitung', 0.15, 53, 0.036)] });
  const endpoint = (elevation: number, diameter: number): Boundary => ({ kind: 'free-jet', elevation, pressureReference: 'gauge', area: Math.PI * diameter ** 2 / 4 });
  const branches: ParallelBranch[] = [
    { id: 'A', name: 'Becken A', pipes: [exercisePipe('Leitung A', 0.08, 140, 0.036)], outlet: endpoint(51, 0.08) },
    { id: 'B', name: 'Becken B', pipes: [exercisePipe('Leitung B', 0.07, 86, 0.036)], outlet: endpoint(58, 0.07) },
  ];
  return { main, branches };
}

export function exercise16(branchLength = 250) {
  const main = project('Übung 16 · Trinkwasserbehälter', 0, tank(-100), { pipes: [exercisePipe('Leitung 3', 2, 600, 0.012), exercisePipe('Leitung 4', 2, 600, 0.012, [fitting('Austritt', 1, { kind: 'exit' })])] });
  const branches: ParallelBranch[] = [
    { id: 'A', name: 'Leitung 1', pipes: [exercisePipe('Leitung 1', 2, 250, 0.012)] },
    { id: 'B', name: 'Leitung 2', pipes: [exercisePipe('Leitung 2', 1, branchLength, 0.012)] },
  ];
  return { main, branches };
}

export function exercise16Reverse(branchLength = 250) {
  return project('Übung 16 · Nachtbetrieb', Math.PI, tank(0), { inlet: tank(-100), pipes: [exercisePipe('Leitung 4', 2, 600, 0.012),
    exercisePipe('Leitung 2', 1, branchLength, 0.012), exercisePipe('Leitung 3', 2, 600, 0.012, [fitting('Austritt', 1, { kind: 'exit' })])] });
}
