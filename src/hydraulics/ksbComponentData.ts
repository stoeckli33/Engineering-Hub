import type { LossKind } from './model';
import { ksbSelectingPumps } from './ksbRoughnessData';

export interface ZetaRange { min: number; max: number }
export interface KsbComponent {
  id: string;
  category: 'valve' | 'fitting';
  kind: LossKind;
  label: string;
  table: 5 | 6 | 7 | 8;
  page: 23 | 24 | 25;
  condition: string;
  form?: number;
  range?: ZetaRange;
  byDn?: Readonly<Record<number, ZetaRange>>;
  transition?: { direction: 'expansion' | 'contraction'; values: readonly number[] };
  geometry?: string;
}

export const ksbComponentSource = (entry: KsbComponent) => ksbSelectingPumps.title + ', S. ' + entry.page + ', Tabelle ' + entry.table;
export const transitionRatios = [0.5, 0.6, 0.7, 0.8, 0.9] as const;

const sizes = [15, 20, 25, 32, 40, 50, 65, 80, 100, 125, 150, 200, 250, 300, 400, 500, 600, 800, 1000];
const repeated = (length: number, value: number) => Array<number>(length).fill(value);
const constant = (min: number, max: number, length: number) => [repeated(length, min), repeated(length, max)] as const;
const valveCondition = 'Kaltwasser, gleichmässige Anströmung, voll geöffnet. Nachlaufverluste bis 12 × DN sind enthalten.';

function valve(id: string, kind: LossKind, label: string, form: number, first: number, [min, max]: readonly [readonly number[], readonly number[]], note?: string): KsbComponent {
  const offset = sizes.indexOf(first);
  return { id, category: 'valve', kind, label, form, table: 5, page: 23,
    condition: note ? valveCondition + ' ' + note : valveCondition,
    byDn: Object.fromEntries(max.map((value, index) => [sizes[offset + index], { min: min[index], max: value }])),
  };
}

// Die über Pfeile verbundenen Tabellenfelder übernehmen denselben Wert. Unterschiede nach DN bleiben erhalten.
const valves: readonly KsbComponent[] = [
  valve('ksb-slide-gate', 'gate', 'Flachschieber mit vollem Durchgang', 1, 15,
    [repeated(19, 0.1), [0.65, 0.6, 0.55, 0.5, 0.5, 0.45, 0.4, 0.35, ...repeated(11, 0.3)]]),
  valve('ksb-round-gate', 'gate', 'Rundschieber mit vollem Durchgang', 2, 50,
    [[0.25, 0.24, 0.23, 0.22, 0.21, 0.19, 0.18, 0.17, 0.16, 0.15, 0.13, 0.12, 0.11, 0.11],
      [0.32, 0.31, 0.30, 0.28, 0.26, 0.25, 0.23, 0.22, 0.20, 0.19, 0.18, 0.16, 0.15, 0.14]]),
  valve('ksb-full-bore-cock', 'ball-valve', 'Hahn mit vollem Durchgang', 3, 15,
    [[0.10, 0.10, 0.09, 0.09, 0.08, 0.08, 0.07, 0.07, 0.06, 0.05, 0.05, 0.04, 0.03, 0.03, 0.02], repeated(15, 0.15)]),
  { id: 'ksb-reduced-bore-cock', category: 'valve', kind: 'ball-valve', label: 'Hahn mit reduziertem Durchgang', form: 3,
    table: 5, page: 23, range: { min: 0.4, max: 1.1 }, condition: valveCondition },
  valve('ksb-butterfly-pn10', 'butterfly-valve', 'Absperrklappe PN 2,5 bis 10', 4, 40,
    [[0.90, 0.59, 0.38, 0.26, 0.20, 0.14, 0.12, 0.09, ...repeated(7, 0.06)],
      [1.20, 1, 0.8, 0.7, 0.62, 0.56, 0.5, 0.42, 0.40, 0.37, 0.33, 0.33, 0.33, 0.30, 0.28]]),
  valve('ksb-butterfly-pn25', 'butterfly-valve', 'Absperrklappe PN 16 bis 25', 4, 50,
    [[2.04, 1.80, 1.55, 1.30, 1.08, 0.84, 0.75, 0.56, 0.48, ...repeated(5, 0.40)],
      [2.50, 2.30, 2.10, 1.90, 1.70, 1.50, 1.30, 1.10, 0.90, 0.83, 0.76, 0.71, 0.67, 0.63]],
    'Die oberen Werte bei DN 50–150 sowie bei DN 800 und DN 1000 gelten laut KSB auch bei PN 40.'),
  valve('ksb-forged-globe', 'stop-valve', 'Durchgangsventil, geschmiedet', 5, 25, constant(6, 6.8, 4)),
  valve('ksb-cast-globe', 'stop-valve', 'Durchgangsventil, gegossen', 6, 15, constant(3, 6, 14)),
  valve('ksb-compact-valve', 'stop-valve', 'Kompaktventil', 7, 15,
    [[0.3, 0.4, 0.6, 0.6, 1, ...repeated(7, 1.1)], [0.3, 0.9, 1.9, 1.9, 1.9, 1.9, 1.9, 2.2, 2.2, 2.3, 2.5, 2.5]]),
  valve('ksb-angle-valve', 'stop-valve', 'Eckventil', 8, 15,
    [repeated(15, 2), [3.1, 3.1, 3.1, 3.1, 3.4, 3.8, 4.1, 4.4, 4.7, 5, 5.3, 5.7, 6, 6.3, 6.6]]),
  valve('ksb-angle-seat', 'stop-valve', 'Schrägsitzventil', 9, 15, constant(1.5, 2.6, 14)),
  valve('ksb-free-flow-valve', 'stop-valve', 'Freiflussventil', 10, 15, constant(0.6, 1.6, 15)),
  valve('ksb-diaphragm-valve', 'stop-valve', 'Membranventil', 11, 15, constant(0.8, 2.7, 11)),
  valve('ksb-check-straight', 'check-valve', 'Rückschlagventil, Geradsitz', 12, 15, constant(3, 6, 12)),
  valve('ksb-check-axial', 'check-valve', 'Rückschlagventil, axial', 13, 15,
    [[...repeated(6, 3.2), 3.7, 5, 7.3, ...repeated(5, 4.3)], [3.4, 3.4, 3.5, 3.6, 3.8, 4.2, 5, 6.4, 8.2, ...repeated(5, 4.6)]],
    'Ab DN 125 mit axialer Erweiterung.'),
  valve('ksb-check-angle', 'check-valve', 'Rückschlagventil, Schrägsitz', 14, 15,
    [[2.5, 2.4, 2.2, 2.1, 2, 1.9, 1.7, 1.6, ...repeated(6, 1.5)], repeated(14, 3)]),
  valve('ksb-foot-valve', 'check-valve', 'Fussventil', 15, 50,
    [[1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.4, 0.4], repeated(9, 3)], 'Einzelarmatur.'),
  valve('ksb-foot-valve-group', 'check-valve', 'Fussventil in Gruppenanordnung', 15, 400,
    [[7, 6.1, 5.5, 4.5, 4], [7, 6.1, 5.5, 4.5, 4]], 'Nur für Gruppenanordnung.'),
  valve('ksb-swing-check', 'check-swing', 'Rückschlagklappe ohne Hebel oder Gewicht', 16, 15,
    [[...repeated(5, 0.5), ...repeated(9, 0.4), ...repeated(5, 0.3)], repeated(19, 3)],
    'Bei höheren Geschwindigkeiten sind kleinere Werte möglich.'),
  valve('ksb-filter', 'filter', 'Filter, gereinigt', 18, 40, constant(2.8, 2.8, 10), 'Gereinigter Zustand.'),
  valve('ksb-strainer', 'strainer', 'Sieb, gereinigt', 19, 40, constant(1, 1, 10), 'Gereinigter Zustand.'),
];

const angleValues = [15, 30, 45, 60, 90] as const;
const elbowRows = [
  ['0', [[0.07, 0.10], [0.14, 0.20], [0.25, 0.35], [0.50, 0.70], [1.15, 1.30]]],
  ['1', [[0.03], [0.07], [0.14, 0.34], [0.19, 0.46], [0.21, 0.51]]],
  ['2', [[0.03], [0.06], [0.09, 0.19], [0.12, 0.26], [0.14, 0.30]]],
  ['≥ 5', [[0.03], [0.06], [0.08, 0.16], [0.10, 0.20], [0.10, 0.20]]],
] as const;

function fitting(id: string, kind: LossKind, label: string, min: number, max = min, condition = 'Kaltwasser. Bezug auf die lokale Rohrgeschwindigkeit.'): KsbComponent {
  return { id, category: 'fitting', kind, label, table: 7, page: 24, range: { min, max }, condition };
}

const elbows = elbowRows.flatMap(([radius, angles], radiusIndex) => angles.flatMap((values, angleIndex) => {
  const angle = angleValues[angleIndex];
  return values.map((value, index) => {
    const surface = index === 0 ? 'glatt' : 'rau';
    const geometry = 'R/D ' + (radiusIndex === 3 ? radius : '= ' + radius);
    return {
      ...fitting('ksb-elbow-' + angle + '-' + radiusIndex + '-' + index, angle === 45 ? 'elbow-45' : 'elbow-90', 'Rohrbogen ' + angle + '°, ' + geometry + ', ' + surface, value),
      table: 6 as const, geometry: angle + '°, ' + geometry + ', ' + surface,
    };
  });
}));

const fixedFittings: readonly KsbComponent[] = [
  ...[45, 60, 90].map((angle, i) => ({
    ...fitting('ksb-mitre-' + angle, angle === 45 ? 'elbow-45' : 'elbow-90', 'Geschweisstes Kniestück ' + angle + '°', [0.15, 0.20, 0.25][i]),
    table: 6 as const, geometry: angle + '°, ' + (i === 0 ? 2 : 3) + ' Rundnähte',
  })),
  ...[1.4, 1.6, 1.8].map((factor, i) => fitting('ksb-combined-elbows-' + (i + 1), 'elbow-90',
    'Zusammengesetzter 90°-Krümmer, Bauform ' + (i + 1) + ' (R/D ≥ 5, glatt)', 0.1 * factor, 0.1 * factor,
    'Kaltwasser. Der Tabellenfaktor ' + factor + ' ist bereits in ζ berücksichtigt.')),
  fitting('ksb-bellows-guided', 'equipment', 'Wellrohrausgleicher mit Leitrohr', 0.3),
  fitting('ksb-bellows-plain', 'equipment', 'Wellrohrausgleicher ohne Leitrohr', 2),
  fitting('ksb-lyre-smooth', 'elbow-90', 'Glattrohr-Lyrabogen', 0.6, 0.8),
  fitting('ksb-lyre-folded', 'elbow-90', 'Faltenrohr-Lyrabogen', 1.3, 1.6),
  fitting('ksb-lyre-corrugated', 'elbow-90', 'Wellrohr-Lyrabogen', 3.2, 4),
  fitting('ksb-inlet-sharp', 'entrance', 'Scharfkantiger Rohreintritt, wandbündig', 0.5),
  fitting('ksb-inlet-sharp-protruding', 'entrance', 'Scharfkantiger Rohreintritt, vorstehend', 3),
  fitting('ksb-inlet-chamfered', 'entrance', 'Rohreintritt mit gebrochener Kante, wandbündig', 0.25),
  fitting('ksb-inlet-chamfered-protruding', 'entrance', 'Rohreintritt mit gebrochener Kante, vorstehend', 0.55),
  fitting('ksb-inlet-bevel', 'entrance', 'Rohreintritt mit angefastem Einlauf', 0.20),
  fitting('ksb-inlet-rounded', 'entrance-rounded', 'Gerundeter Rohreintritt', 0.05),
  ...[75, 60, 45].map((angle, i) => fitting('ksb-inlet-oblique-' + angle, 'entrance', 'Schräger Rohreintritt, δ = ' + angle + '°', [0.6, 0.7, 0.8][i])),
  fitting('ksb-outlet-uniform', 'exit', 'Rohraustritt in Behälter, gleichmässige Strömung', 1, 1, 'Auslauf nach geradem Rohr. Bilanzpunkt an der Flüssigkeitsoberfläche des Behälters.'),
  fitting('ksb-outlet-disturbed', 'exit', 'Rohraustritt in Behälter, stark gestörte Strömung', 2, 2, 'Auslauf unmittelbar nach Bogen oder Armatur. Bilanzpunkt an der Flüssigkeitsoberfläche des Behälters.'),
  ...[0.3, 0.4, 0.5, 0.6, 0.7, 0.8].flatMap((ratio, i) => [
    { ...fitting('ksb-short-venturi-' + i, 'venturi', 'Kurzventurirohr 30°, d/D = ' + ratio, [21, 6, 2, 0.7, 0.3, 0.2][i]), page: 25 as const },
    { ...fitting('ksb-orifice-' + i, 'equipment', 'Normblende, d/D = ' + ratio, [300, 85, 30, 12, 4.5, 2][i]), page: 25 as const },
  ]),
  { ...fitting('ksb-water-meter', 'equipment', 'Wasserzähler', 10), page: 25 as const },
];

function transition(id: string, label: string, direction: 'expansion' | 'contraction', values: readonly number[], geometry: string): KsbComponent {
  return { id, category: 'fitting', kind: direction, label, table: 8, page: 25, geometry, transition: { direction, values },
    condition: 'Kaltwasser. Bezug auf den Eintrittsquerschnitt. Linear interpoliert für d/D von 0,5 bis 0,9.' };
}

const transitions = [
  transition('ksb-expansion-abrupt', 'Querschnittserweiterung, abrupt', 'expansion', [0.56, 0.41, 0.26, 0.13, 0.04], 'Typ I'),
  transition('ksb-expansion-8', 'Querschnittserweiterung, 8°', 'expansion', [0.07, 0.05, 0.03, 0.02, 0.01], 'Typ II, α = 8°'),
  transition('ksb-expansion-15', 'Querschnittserweiterung, 15°', 'expansion', [0.15, 0.11, 0.07, 0.03, 0.01], 'Typ II, α = 15°'),
  transition('ksb-expansion-20', 'Querschnittserweiterung, 20°', 'expansion', [0.23, 0.17, 0.11, 0.05, 0.02], 'Typ II, α = 20°'),
  transition('ksb-contraction-abrupt', 'Querschnittsverengung, abrupt', 'contraction', [4.8, 2.01, 0.88, 0.34, 0.11], 'Typ III'),
  transition('ksb-contraction-conical', 'Querschnittsverengung, 20° < α < 40°', 'contraction', [0.21, 0.10, 0.05, 0.02, 0.01], 'Typ IV'),
];

export const ksbComponentCatalog: readonly KsbComponent[] = [...valves, ...elbows, ...fixedFittings, ...transitions];
