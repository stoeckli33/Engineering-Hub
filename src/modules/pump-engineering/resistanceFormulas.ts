import type { FormulaGroup } from '../../components/FormulaPanel';
import { hydraulicFormulas } from './formulas';
import { isLumpedSuctionActive, type FrictionCorrelation, type HydraulicProject, type PipeSegment } from './model';

const lossPressure: FormulaGroup = {
  id: 'resistance-pressure', title: 'Druckverlust',
  equations: ['Δp_v = ρ · g · H_v'],
  variables: [['Δpᵥ', 'Druckverlust', 'Pa'], ['ρ', 'Dichte des Fördermediums', 'kg/m³'], ['g', 'Erdbeschleunigung', 'm/s²'], ['Hᵥ', 'Verlusthöhe', 'm']],
};

const sectionFormulas: FormulaGroup[] = [
  {
    id: 'resistance-flow', title: 'Querschnitt und Strömung',
    equations: ['A = (π · D_i²) / 4', 'v = Q / A', 'Re = (v · D_i) / ν = (ρ · v · D_i) / μ'],
    variables: [['A', 'Durchströmte Fläche', 'm²'], ['Dᵢ', 'Rohrinnendurchmesser', 'm'], ['Q', 'Volumenstrom', 'm³/s'],
      ['v', 'Strömungsgeschwindigkeit', 'm/s'], ['Re', 'Reynolds-Zahl', '–'], ['ν', 'Kinematische Viskosität', 'm²/s'], ['μ', 'Dynamische Viskosität', 'Pa·s']],
  },
  {
    id: 'resistance-loss', title: 'Einzelverluste und Verlustsumme',
    equations: ['H_v,i = N_i · ζ_i · v_i² / (2 · g)', 'H_v,ges = ∑_j H_v,R,j + ∑_i H_v,i'],
    variables: [['Nᵢ', 'Anzahl gleicher Bauteile', '–'], ['ζᵢ', 'Einzelverlustbeiwert', '–'],
      ['vᵢ', 'Geschwindigkeit am Bezugsquerschnitt', 'm/s'], ['Hᵥ,ᵢ', 'Verlusthöhe des Bauteils', 'm'],
      ['Hᵥ,ges', 'Gesamte Verlusthöhe', 'm']],
    explanation: 'Die Einzelverluste verwenden den Bezugsquerschnitt des Bauteils. Weitere Verlustansätze erscheinen im zugehörigen Rechenweg.',
  },
];

const darcy = hydraulicFormulas.find(({ id }) => id === 'friction')!;
const alternativeFriction: Record<Exclude<FrictionCorrelation, 'colebrook'>, readonly string[]> = {
  haaland: ['λ = [−1.8 · log_10((k / (3.7 · D))^1.11 + 6.9 / Re)]^−2'],
  'swamee-jain': ['λ = 0.25 / [log_10(k / (3.7 · D) + 5.74 / Re^0.9)]²'],
  churchill: ['λ = 8 · [(8 / Re)¹² + (A + B)^−1.5]^(1/12)', 'A = [−2.457 · ln((7 / Re)^0.9 + 0.27 · k / D)]¹⁶', 'B = (37530 / Re)¹⁶'],
};

function frictionFormulas(pipes: readonly PipeSegment[]): FormulaGroup {
  const automatic = new Set(pipes.filter(({ frictionMode }) => frictionMode === 'auto').map(({ frictionCorrelation }) => frictionCorrelation ?? 'colebrook'));
  if (!pipes.length) automatic.add('colebrook');
  const manual = pipes.some(({ frictionMode }) => frictionMode === 'manual');
  if (automatic.size === 1 && automatic.has('colebrook') && !manual) return darcy;
  const [laminar, colebrook, zeta, head] = darcy.expressions!;
  return { ...darcy,
    expressions: [...(automatic.size ? [laminar] : []), ...(automatic.has('colebrook') ? [colebrook] : []), zeta, head],
    equations: [...(manual ? ['λ = λ_vorgegeben'] : []), ...[...automatic].flatMap((method) => method === 'colebrook' ? [] : alternativeFriction[method])],
    note: automatic.size ? 'Reibungsverfahren gemäss Rohrabschnitt. Für Colebrook, Haaland und Swamee–Jain interpoliert das Tool zwischen Re = 2320 und Re = 4000.'
      : 'Diese Rohrabschnitte verwenden vorgegebene Darcy-Beiwerte aus den Projektdaten.',
  };
}

const lumpedSuction: FormulaGroup = {
  id: 'resistance-suction', title: 'Pauschale Saugverluste',
  equations: ['H_v,S = x / 100 · H_v,D'],
  variables: [['x', 'Anteil der druckseitigen Verlusthöhe', '%'], ['Hᵥ,S', 'Saugseitige Verlusthöhe', 'm'], ['Hᵥ,D', 'Druckseitige Verlusthöhe', 'm']],
};

const quadratic: FormulaGroup = {
  id: 'resistance-quadratic', title: 'Quadratische Verlustkennlinie',
  equations: ['H_v = K · Q²'],
  variables: [['K', 'Widerstandskoeffizient', 'm/(m³/s)²'], ['Q', 'Volumenstrom', 'm³/s']],
};

const tabulated: FormulaGroup = {
  id: 'resistance-table', title: 'Tabellierte Verlustkennlinie',
  equations: ['H_v = H_v,1 + (H_v,2 − H_v,1) · (Q − Q_1) / (Q_2 − Q_1)'],
  variables: [['Q, Q₁, Q₂', 'Volumenstrom und benachbarte Stützstellen', 'm³/s'],
    ['Hᵥ,₁, Hᵥ,₂', 'Verlusthöhen der Stützstellen', 'm']],
  explanation: 'Das Tool interpoliert linear zwischen den benachbarten Stützstellen innerhalb des Tabellenbereichs.',
};

export function resistanceFormulas(resistance: HydraulicProject['resistance'], pipes: readonly PipeSegment[] = []): FormulaGroup[] {
  if (resistance.mode === 'quadratic') return [quadratic, lossPressure];
  if (resistance.mode === 'table') return [tabulated, lossPressure];
  const lumped = isLumpedSuctionActive(resistance);
  return [sectionFormulas[0], frictionFormulas(pipes.filter((pipe) => pipe.enabled && (!lumped || pipe.side !== 'suction'))), sectionFormulas[1],
    ...(lumped ? [lumpedSuction] : []), lossPressure];
}
