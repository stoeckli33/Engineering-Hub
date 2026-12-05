import type { Boundary, HydraulicProject, LossElement, PipeSegment } from './model';
import { formatNumber as n, gravity as GRAVITY } from './units';

const ENERGY_SOURCE = 'TU Graz, Auslegung von Pumpen und Anlagen, S. 64 und 74–76';
const PIPE_SOURCE = 'KSB, Auslegung von Kreiselpumpen, S. 18–24';
const COLEBROOK_SOURCE = 'TU Graz, Berechnungen, Beispiele und Lösungen, Beispiel 18 und Colebrook (1939)';
const DIFFUSER_SOURCE = 'TU Graz, Berechnungen, Beispiele und Lösungen, Beispiel 1 (PDF-S. 59)';
const SUCTION_LOSS_SOURCE = 'TU Graz, Berechnungen, Beispiele und Lösungen, Beispiel 5 (PDF-S. 69)';
const LAMINAR_LIMIT = 2320;
const TURBULENT_LIMIT = 4000;

export interface AnalysisIssue {
  severity: 'missing' | 'warning' | 'critical' | 'error';
  message: string;
  fields?: readonly string[];
}

export interface TraceStep {
  label: string;
  formula: string;
  substitution: string;
  value: number;
  unit: string;
  source?: string;
  note?: string;
}

export interface BoundaryResult {
  elevation: number;
  absolutePressure: number;
  gaugePressure: number;
  velocity: number;
  dynamicPressure: number;
  totalHead: number;
}

export interface FittingResult {
  id: string;
  name: string;
  velocity: number;
  referenceArea: number;
  referenceDiameter?: number;
  zeta: number | null;
  lossHead: number;
  pressureLoss: number;
  source: string;
  trace: TraceStep[];
}

export interface PipeResult {
  id: string;
  name: string;
  flow: number;
  area: number;
  velocity: number;
  reynolds: number;
  regime: 'stagnant' | 'laminar' | 'transition' | 'turbulent';
  frictionFactor: number | null;
  frictionZeta: number | null;
  pipeLossHead: number;
  lossHead: number;
  pressureLoss: number;
  fittings: FittingResult[];
  trace: TraceStep[];
}

export interface SystemResult {
  target: HydraulicProject['target'];
  targetValue: number;
  targetUnit: 'm' | 'Pa';
  flow: number;
  density: number;
  massFlow: number;
  dynamicViscosity: number;
  kinematicViscosity: number;
  geodeticHead: number;
  pressureHead: number;
  velocityHead: number;
  staticHead: number;
  dynamicHead: number;
  head: number;
  lossHead: number;
  pressureLoss: number;
  modelledLossHead?: number;
  lumpedSuctionHead?: number;
  inlet?: BoundaryResult;
  outlet?: BoundaryResult;
  pipes: PipeResult[];
  trace: TraceStep[];
}

export interface SystemAnalysis {
  issues: AnalysisIssue[];
  result?: SystemResult;
}

function isNumeric(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value);
}

function isPositive(value: number | undefined): value is number {
  return isNumeric(value) && value > 0;
}

function isNonNegative(value: number | undefined): value is number {
  return isNumeric(value) && value >= 0;
}

export function resolveViscosity(fluid: HydraulicProject['fluid']) {
  const { density, viscosity, viscosityKind } = fluid;
  if (!isPositive(density) || !isPositive(viscosity)) return undefined;

  const dynamic = viscosityKind === 'dynamic' ? viscosity : viscosity * density;
  const kinematic = viscosityKind === 'kinematic' ? viscosity : viscosity / density;
  return isPositive(dynamic) && isPositive(kinematic) ? { dynamic, kinematic } : undefined;
}

export function absolutePressure(value: number, reference: Boundary['pressureReference'], atmosphericPressure: number) {
  return reference === 'gauge' ? value + atmosphericPressure : value;
}

export function pressureFromAbsolute(value: number, reference: Boundary['pressureReference'], atmosphericPressure: number) {
  return reference === 'gauge' ? value - atmosphericPressure : value;
}

export function circularArea(diameter: number) {
  return Math.PI * diameter ** 2 / 4;
}

export function colebrookFrictionFactor(reynolds: number, relativeRoughness: number) {
  if (!isPositive(reynolds) || !isNonNegative(relativeRoughness) || relativeRoughness >= 1) return NaN;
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

export function darcyFrictionFactor(reynolds: number, relativeRoughness: number): number | null {
  if (!isNonNegative(reynolds) || !isNonNegative(relativeRoughness) || relativeRoughness >= 1) return NaN;
  if (reynolds === 0) return null;
  if (reynolds <= LAMINAR_LIMIT) return 64 / reynolds;
  if (reynolds >= TURBULENT_LIMIT) return colebrookFrictionFactor(reynolds, relativeRoughness);

  const fraction = (reynolds - LAMINAR_LIMIT) / (TURBULENT_LIMIT - LAMINAR_LIMIT);
  const laminar = 64 / LAMINAR_LIMIT;
  const turbulent = colebrookFrictionFactor(TURBULENT_LIMIT, relativeRoughness);
  return laminar + fraction * (turbulent - laminar);
}

function addIssue(issues: AnalysisIssue[], message: string, severity: AnalysisIssue['severity'] = 'error', ...fields: string[]) {
  issues.push(fields.length ? { severity, message, fields } : { severity, message });
}

function inputSeverity(value: number | undefined) {
  return value === undefined ? 'missing' : 'error';
}

function blocksCalculation({ severity }: AnalysisIssue) {
  return severity === 'error' || severity === 'missing';
}

function addStep(trace: TraceStep[], label: string, formula: string, substitution: string, value: number, unit: string, source?: string, note?: string) {
  trace.push({ label, formula, substitution, value, unit, source, note });
}

interface CalculationContext {
  flow: number;
  kinematicViscosity: number;
  rhoG: number;
  issues: AnalysisIssue[];
  trace: TraceStep[];
}

function readBoundary(boundary: Boundary, position: 'inlet' | 'outlet' | 'loop', flow: number, atmosphericPressure: number, pressureUnknown: boolean, issues: AnalysisIssue[]) {
  const label = position === 'loop' ? 'Gemeinsamer Bilanzpunkt' : position === 'inlet' ? 'Eintritt' : 'Austritt';
  const atmospheric = boundary.kind === 'open-tank' || boundary.kind === 'free-jet';
  const usesArea = boundary.kind === 'pipe-section' || boundary.kind === 'free-jet';
  const { elevation, pressure, pressureReference, area } = boundary;
  if (!isNumeric(elevation)) addIssue(issues, `${label}: gib die geodätische Höhe z ein.`, inputSeverity(elevation), `${position}.elevation`);
  if (usesArea && !isPositive(area)) addIssue(issues, `${label}: gib einen positiven Strömungsquerschnitt A ein.`, inputSeverity(area), `${position}.area`);
  if (pressureUnknown && atmospheric) {
    addIssue(issues, `${label}: der Druck ist durch die Atmosphäre vorgegeben. Wähle einen geschlossenen Behälter oder einen Rohrquerschnitt als Bilanzgrenze.`, 'error', `${position}.kind`);
  }

  let pressureAbsolute: number | undefined;
  if (atmospheric) pressureAbsolute = atmosphericPressure;
  else if (!pressureUnknown && isNumeric(pressure)) pressureAbsolute = absolutePressure(pressure, pressureReference, atmosphericPressure);
  if (!pressureUnknown && !isNonNegative(pressureAbsolute)) {
    addIssue(issues, `${label}: gib einen Druck ein, der einen nichtnegativen Absolutdruck ergibt.`, inputSeverity(pressure), `${position}.pressure`);
  }
  if (!isNumeric(elevation) || (usesArea && !isPositive(area))) return undefined;

  return { elevation, pressureAbsolute, velocity: usesArea && area !== undefined ? flow / area : 0 };
}

function fittingLoss(fitting: LossElement, pipeDiameter: number, pipeArea: number, context: CalculationContext): FittingResult | undefined {
  const { issues, trace, flow, rhoG } = context;
  const firstStep = trace.length;
  const { count, method, value, reference, referenceSize, outletArea } = fitting;
  const name = fitting.name.trim() || fitting.kind;
  const field = `fitting.${fitting.id}`;
  if (!isPositive(count) || !Number.isSafeInteger(count)) {
    addIssue(issues, `${name}: die Anzahl muss eine positive ganze Zahl sein.`, inputSeverity(count), `${field}.count`);
    return undefined;
  }
  if (!isNonNegative(value)) {
    addIssue(issues, `${name}: ein nichtnegativer Verlustwert oder Gütegrad ist erforderlich.`, inputSeverity(value), `${field}.value`);
    return undefined;
  }
  if (reference !== 'pipe' && !isPositive(referenceSize)) {
    addIssue(issues, `${name}: gib einen positiven Bezugsdurchmesser oder -querschnitt ein.`, inputSeverity(fitting.referenceSize), `${field}.referenceSize`);
    return undefined;
  }

  const area = reference === 'pipe' ? pipeArea : reference === 'diameter' ? circularArea(referenceSize!) : referenceSize!;
  const velocity = flow / area;
  const velocityHead = velocity ** 2 / (2 * GRAVITY);
  const source = fitting.source.trim();
  if (!source) addIssue(issues, `${name}: für den eingegebenen Verlustwert fehlt die Quellenangabe.`, 'warning');
  const referenceDescription = reference === 'pipe' ? `Rohrinnendurchmesser ${n(pipeDiameter)} m` : 'individuelle Bezugsfläche';
  addStep(trace, `${name} · Bezugsgeschwindigkeit`, 'vᵢ = Q/Aᵢ', `${n(flow)} m³/s / ${n(area)} m²`, velocity, 'm/s', ENERGY_SOURCE, referenceDescription);

  let lossHead: number;
  let zeta: number | null = null;
  let formula: string;
  let substitution: string;
  let assumption = '';
  switch (method) {
    case 'zeta':
      zeta = value;
      lossHead = count * zeta * velocityHead;
      formula = 'Hᵥᵢ = Nᵢ · ζᵢ · vᵢ²/(2·g)';
      substitution = `${count} · ${n(zeta)} · (${n(velocity)} m/s)² / (2 · ${GRAVITY} m/s²)`;
      break;
    case 'pressure':
      lossHead = count * value / rhoG;
      formula = 'Hᵥᵢ = Anzahl · Δpᵥᵢ/(ρ·g)';
      substitution = `${count} · ${n(value)} Pa / (${n(rhoG)} N/m³)`;
      break;
    case 'head':
      lossHead = count * value;
      formula = 'Hᵥᵢ = Anzahl · Hᵥ,Einzel';
      substitution = `${count} · ${n(value)} m`;
      break;
    case 'coefficient':
      lossHead = count * value * flow ** 2;
      formula = 'Hᵥᵢ = Anzahl · K · Q²';
      substitution = `${count} · ${n(value)} m/(m³/s)² · (${n(flow)} m³/s)²`;
      break;
    case 'diffuser': {
      if (value > 1 || !isPositive(outletArea) || outletArea <= area) {
        addIssue(issues, `${name}: der Diffusor benötigt 0 ≤ ηᴅ ≤ 1 und einen Austrittsquerschnitt grösser als den Bezugsquerschnitt.`, 'error',
          ...(value > 1 ? [`${field}.value`] : []), ...(!isPositive(outletArea) || outletArea <= area ? [`${field}.outletArea`] : []));
        return undefined;
      }
      const outletVelocity = flow / outletArea;
      lossHead = count * (1 - value) * (velocity ** 2 - outletVelocity ** 2) / (2 * GRAVITY);
      formula = 'Hᵥᵢ = Anzahl · (1 − ηᴅ) · (v₁² − v₂²)/(2·g)';
      substitution = `${count} · (1 − ${n(value)}) · ((${n(velocity)} m/s)² − (${n(outletVelocity)} m/s)²) / (2 · ${GRAVITY} m/s²)`;
      assumption = ' ηᴅ ist das Verhältnis der erzielten zur idealen Druckhöhenrückgewinnung bei gleichem Höhenbezug.';
      break;
    }
  }

  if ((method === 'pressure' || method === 'head') && lossHead > 0) {
    addIssue(issues, flow === 0
      ? `${name}: ein direkt eingegebener Verlust grösser null wird trotz Q = 0 übernommen. Prüfe, ob er für diesen Punkt gilt.`
      : `${name}: der direkt eingegebene Verlust gilt für den gewählten Berechnungspunkt. Ohne weitere Daten ist kein Volumenstromgesetz bekannt.`, 'warning');
  }
  const pressureLoss = rhoG * lossHead;
  const formulaSource = method === 'diffuser' || method === 'coefficient' ? DIFFUSER_SOURCE : PIPE_SOURCE;
  const valueSource = source ? `Herkunft des eingegebenen Wertes: ${source}.` : 'Der eingegebene Verlustwert hat keine Quellenangabe.';
  addStep(trace, `${name} · Verlusthöhe`, formula, substitution, lossHead, 'm', formulaSource, valueSource + assumption);
  addStep(trace, `${name} · Druckverlust`, 'Δpᵥᵢ = ρ·g·Hᵥᵢ', `${n(rhoG)} N/m³ · ${n(lossHead)} m`, pressureLoss, 'Pa', PIPE_SOURCE);
  if (method !== 'zeta' && velocityHead > 0) {
    const equivalentZeta = lossHead / count / velocityHead;
    if (Number.isFinite(equivalentZeta)) {
      zeta = equivalentZeta;
      addStep(trace, `${name} · Äquivalenter Verlustbeiwert`, 'ζᵢ,eq = Hᵥᵢ/(Anzahl · vᵢ²/(2·g))', `${n(lossHead)} m / (${count} · ${n(velocityHead)} m)`, equivalentZeta, '1', PIPE_SOURCE, 'Äquivalenter Wert am berechneten Punkt.');
    }
  }
  return { id: fitting.id, name, velocity, referenceArea: area,
    referenceDiameter: reference === 'pipe' ? pipeDiameter : reference === 'diameter' ? referenceSize : undefined,
    zeta, lossHead, pressureLoss, source, trace: trace.slice(firstStep) };
}

function calculatePipe(pipe: PipeSegment, context: CalculationContext): PipeResult | undefined {
  const { flow, kinematicViscosity, rhoG, trace, issues } = context;
  const firstStep = trace.length;
  const { diameter, length, roughness, frictionMode } = pipe;
  const name = pipe.name.trim() || pipe.id;
  const field = `pipe.${pipe.id}`;
  if (!isPositive(diameter)) addIssue(issues, `${name}: gib einen positiven Rohrinnendurchmesser D ein.`, inputSeverity(diameter), `${field}.diameter`);
  if (!isNonNegative(length)) addIssue(issues, `${name}: gib eine Rohrlänge L ab 0 ein.`, inputSeverity(length), `${field}.length`);
  if (!isPositive(diameter) || !isNonNegative(length)) return undefined;

  const area = circularArea(diameter);
  const velocity = flow / area;
  const reynolds = velocity * diameter / kinematicViscosity;
  if (![area, velocity, reynolds].every(Number.isFinite) || area <= 0) {
    addIssue(issues, `${name}: Q, D und ν führen zu einem numerisch ungültigen Strömungswert.`);
    return undefined;
  }

  const regime: PipeResult['regime'] = reynolds === 0 ? 'stagnant'
    : reynolds <= LAMINAR_LIMIT ? 'laminar'
      : reynolds < TURBULENT_LIMIT ? 'transition' : 'turbulent';
  if (regime === 'transition') addIssue(issues, `${name}: Re liegt im Übergangsbereich ${LAMINAR_LIMIT} < Re < ${TURBULENT_LIMIT}. Automatische λ-Werte in diesem Bereich sind interpolierte Näherungen.`, 'warning');
  if (frictionMode === 'manual' && !isNonNegative(pipe.frictionFactor)) {
    addIssue(issues, `${name}: bei manueller Rohrreibung ist λ ≥ 0 erforderlich.`, inputSeverity(pipe.frictionFactor), `${field}.frictionFactor`);
    return undefined;
  }
  if (roughness !== undefined && (!isNonNegative(roughness) || roughness >= diameter)) {
    addIssue(issues, `${name}: für eine angegebene Rauheit gilt 0 ≤ k < D.`, 'error', `${field}.roughness`);
    return undefined;
  }
  if (frictionMode === 'auto' && reynolds > LAMINAR_LIMIT && roughness === undefined) {
    addIssue(issues, `${name}: für automatische Rohrreibung oberhalb von Re = ${LAMINAR_LIMIT} ist die Rauheit k erforderlich. Für ein hydraulisch glattes Rohr kann 0 eingegeben werden.`, 'missing', `${field}.roughness`);
    return undefined;
  }

  const relativeRoughness = (roughness ?? 0) / diameter;
  const frictionFactor = frictionMode === 'manual' ? pipe.frictionFactor! : darcyFrictionFactor(reynolds, relativeRoughness);
  const velocityHead = velocity ** 2 / (2 * GRAVITY);
  // At vanishing flow the Hagen–Poiseuille expression avoids multiplying a very large λ by a very small v².
  const pipeLossHead = reynolds === 0 ? 0 : frictionMode === 'auto' && regime === 'laminar'
    ? 32 * kinematicViscosity * length * velocity / (GRAVITY * diameter ** 2)
    : frictionFactor! * (length / diameter) * velocityHead;
  addStep(trace, `${name} · Strömungsquerschnitt`, 'A = π·D²/4', `π · (${n(diameter)} m)² / 4`, area, 'm²', ENERGY_SOURCE);
  addStep(trace, `${name} · Geschwindigkeit`, 'v = Q/A', `${n(flow)} m³/s / ${n(area)} m²`, velocity, 'm/s', ENERGY_SOURCE);
  addStep(trace, `${name} · Reynolds-Zahl`, 'Re = v·D/ν', `${n(velocity)} m/s · ${n(diameter)} m / (${n(kinematicViscosity)} m²/s)`, reynolds, '1', PIPE_SOURCE);
  if (frictionFactor !== null) {
    if (frictionMode === 'manual') {
      addStep(trace, `${name} · Darcy-Beiwert`, 'λ = λᵥₒᵣgegeben', n(frictionFactor), frictionFactor, '1', 'Projekteingabe');
    } else if (regime === 'laminar') {
      addStep(trace, `${name} · Darcy-Beiwert`, 'λ = 64/Re', `64 / ${n(reynolds)}`, frictionFactor, '1', PIPE_SOURCE);
    } else if (regime === 'transition') {
      const lambdaLow = 64 / LAMINAR_LIMIT;
      const lambdaHigh = colebrookFrictionFactor(TURBULENT_LIMIT, relativeRoughness);
      addStep(trace, `${name} · Darcy-Beiwert`, 'λ = λ_lam + (Re − Re_lam)/(Re_turb − Re_lam) · (λ_turb − λ_lam)', `${n(lambdaLow)} + (${n(reynolds)} − ${LAMINAR_LIMIT})/(${TURBULENT_LIMIT} − ${LAMINAR_LIMIT}) · (${n(lambdaHigh)} − ${n(lambdaLow)})`, frictionFactor, '1', 'Lineare Interpolation des Moduls', 'Näherung zwischen der laminaren Skriptgrenze und dem turbulenten Bezugswert.');
    } else {
      addStep(trace, `${name} · Darcy-Beiwert`, '1/√λ = −2·log₁₀(k/(3.70·D) + 2.51/(Re·√λ))', `Re = ${n(reynolds)}, k/D = ${n(relativeRoughness)}`, frictionFactor, '1', COLEBROOK_SOURCE, 'Bisektion in x = 1/√λ.');
    }
  }

  const pipeZeta = frictionFactor === null ? null : frictionFactor * length / diameter;
  if (pipeZeta !== null) {
    addStep(trace, `${name} · Rohrverlustbeiwert`, 'ζᴿ = λ·L/D', `${n(frictionFactor!)} · ${n(length)} m / ${n(diameter)} m`, pipeZeta, '1', PIPE_SOURCE);
  }
  const laminarAuto = frictionMode === 'auto' && regime === 'laminar';
  const pipeLossSubstitution = laminarAuto ? `32 · ${n(kinematicViscosity)} m²/s · ${n(length)} m · ${n(velocity)} m/s / (${GRAVITY} m/s² · (${n(diameter)} m)²)`
    : pipeZeta === null ? 'v = 0 m/s' : `${n(pipeZeta)} · (${n(velocity)} m/s)² / (2 · ${GRAVITY} m/s²)`;
  addStep(trace, `${name} · Rohrreibungsverlust`, laminarAuto ? 'Hᵥᴿ = 32·ν·L·v/(g·D²)' : 'Hᵥᴿ = ζᴿ·v²/(2·g)', pipeLossSubstitution, pipeLossHead, 'm', PIPE_SOURCE,
    laminarAuto ? 'Algebraische Form der laminaren Darcy-Gleichung.' : 'Bei Stillstand ist der Reibungsverlust null.');
  addStep(trace, `${name} · Rohrreibungsdruckverlust`, 'Δpᵥᴿ = ρ·g·Hᵥᴿ', `${n(rhoG)} N/m³ · ${n(pipeLossHead)} m`, rhoG * pipeLossHead, 'Pa', PIPE_SOURCE);
  const pipeTrace = trace.slice(firstStep);

  const fittings = pipe.fittings.filter((element) => element.enabled)
    .map((element) => fittingLoss(element, diameter, area, context))
    .filter((entry) => entry !== undefined);
  const lossHead = pipeLossHead + fittings.reduce((sum, fitting) => sum + fitting.lossHead, 0);
  return { id: pipe.id, name, flow, area, velocity, reynolds, regime, frictionFactor, frictionZeta: pipeZeta, pipeLossHead, lossHead,
    pressureLoss: rhoG * lossHead, fittings, trace: pipeTrace };
}

export function analyzePipe(pipe: PipeSegment, flow: number | undefined, fluid: HydraulicProject['fluid']) {
  const issues: AnalysisIssue[] = [];
  const trace: TraceStep[] = [];
  const viscosity = resolveViscosity(fluid);
  if (!pipe.enabled || !isNonNegative(flow) || !isPositive(fluid.density) || !viscosity) return { issues, trace };
  const result = calculatePipe(pipe, { flow, kinematicViscosity: viscosity.kinematic, rhoG: fluid.density * GRAVITY, issues, trace });
  if (issues.some(blocksCalculation) || trace.some(({ value }) => !Number.isFinite(value))) return { issues, trace: [] };
  return { issues, trace, result };
}

export function suctionLossAt(project: HydraulicProject, flow: number, fluid = project.fluid) {
  if (project.resistance.mode !== 'sections' || project.resistance.suctionPercent !== undefined) return undefined;
  let head = 0;
  for (const pipe of project.pipes) {
    if (!pipe.enabled || pipe.side !== 'suction') continue;
    const result = analyzePipe(pipe, flow, fluid).result;
    if (!result) return undefined;
    head += result.lossHead;
  }
  return isNonNegative(head) ? head : undefined;
}

function isTank(boundary: Boundary) {
  return boundary.kind === 'open-tank' || boundary.kind === 'closed-tank';
}

function checkExit(pipes: PipeSegment[], project: HydraulicProject, context: CalculationContext) {
  const exits = pipes.flatMap((pipe) => pipe.fittings.filter((fitting) => fitting.enabled && fitting.kind === 'exit').map((fitting) => ({ pipe, fitting })));
  const terminalTank = project.layout === 'open-path' && isTank(project.outlet);
  if (exits.some(({ pipe }) => !terminalTank || pipe !== pipes.at(-1)) || exits.length > 1 || exits.some(({ fitting }) => fitting.count !== 1)) {
    addIssue(context.issues, 'Der Austrittsverlust in einen grossen Behälter gehört einmal an die letzte aktive Rohrleitung mit Tank-Bilanzgrenze. Für den freien Strahl wird seine Geschwindigkeitshöhe bilanziert.', 'error', ...exits.map(({ fitting }) => `fitting.${fitting.id}.count`));
  } else if (terminalTank && pipes.length > 0 && exits.length === 0 && context.flow > 0) {
    addIssue(context.issues, 'Für den Austritt in den Behälter ist kein Austrittsverlust erfasst. Falls der Strahl im Behälter dissipiert, ergänze das entsprechende Bauteil.', 'warning');
  }
}

function calculateResistance(project: HydraulicProject, context: CalculationContext) {
  const { mode, points, coefficient, suctionPercent } = project.resistance;
  const { flow, issues, trace } = context;
  const pipes: PipeResult[] = [];

  if (mode === 'quadratic') {
    if (!isNonNegative(coefficient)) {
      addIssue(issues, 'Für die quadratische Verlustkennlinie ist ein nichtnegativer Wert K erforderlich.', inputSeverity(coefficient), 'resistance.coefficient');
      return undefined;
    }
    const lossHead = coefficient * flow ** 2;
    addStep(trace, 'Quadratische Verlustkennlinie', 'ΣHᵥ = K·Q²', `${n(coefficient)} m/(m³/s)² · (${n(flow)} m³/s)²`, lossHead, 'm', 'Projekteingabe', 'K beschreibt die gesamten Verluste ohne Geschwindigkeitshöhendifferenz an den Bilanzgrenzen.');
    return { pipes, lossHead };
  }

  if (mode === 'table') {
    const invalidPoints = points.flatMap((point, index) => {
      const field = `point.${point.id ?? index}`;
      const invalidFlow = !isNonNegative(point.flow) || points.some((other) => other !== point && point.flow === other.flow);
      return [...(invalidFlow ? [`${field}.flow`] : []), ...(!isNonNegative(point.head) ? [`${field}.head`] : [])];
    });
    const sorted = points.flatMap(({ flow, head }) => isNonNegative(flow) && isNonNegative(head) ? [{ flow, head }] : [])
      .sort((left, right) => left.flow - right.flow);
    if (sorted.length < 2 || invalidPoints.length) {
      addIssue(issues, 'Mindestens zwei vollständige Stützpunkte mit verschiedenen nichtnegativen Volumenströmen und Verlusthöhen werden benötigt.', 'error', ...(invalidPoints.length ? invalidPoints : ['resistance.mode']));
      return undefined;
    }
    if (flow < sorted[0].flow || flow > sorted[sorted.length - 1].flow) {
      addIssue(issues, `Q liegt ausserhalb des Tabellenbereichs ${n(sorted[0].flow)}–${n(sorted[sorted.length - 1].flow)} m³/s. Das Modell extrapoliert die Verlustkennlinie nicht.`, 'error', 'flow');
      return undefined;
    }
    const upperIndex = Math.max(1, sorted.findIndex((point) => point.flow >= flow));
    const lower = sorted[upperIndex - 1];
    const upper = sorted[upperIndex];
    const fraction = (flow - lower.flow) / (upper.flow - lower.flow);
    const lossHead = lower.head + (upper.head - lower.head) * fraction;
    addStep(trace, 'Tabellierte Verlustkennlinie', 'ΣHᵥ = Hᵥ₁ + (Hᵥ₂ − Hᵥ₁)·(Q − Q₁)/(Q₂ − Q₁)', `${n(lower.head)} m + (${n(upper.head)} m − ${n(lower.head)} m) · (${n(flow)} − ${n(lower.flow)})/(${n(upper.flow)} − ${n(lower.flow)})`, lossHead, 'm', 'Projekteingabe', 'Lineare Interpolation. Q, Q₁ und Q₂ werden in m³/s eingesetzt.');
    return { pipes, lossHead };
  }

  const enabled = project.pipes.filter((pipe) => pipe.enabled && (suctionPercent === undefined || pipe.side !== 'suction'));
  checkExit(enabled, project, context);
  let dischargeLossHead = 0;
  for (const pipe of enabled) {
    const result = calculatePipe(pipe, context);
    if (!result) continue;

    pipes.push(result);
    if (pipe.side === 'discharge') dischargeLossHead += result.lossHead;
  }

  let suctionLossHead = 0;
  if (suctionPercent !== undefined) {
    if (!isNonNegative(suctionPercent) || !enabled.some((pipe) => pipe.side === 'discharge')) {
      addIssue(issues, 'Ein prozentualer Saugverlust benötigt einen nichtnegativen Prozentsatz und mindestens eine aktive Druckleitung.', 'error', 'resistance.suctionPercent');
      return undefined;
    }
    suctionLossHead = dischargeLossHead * suctionPercent / 100;
    addStep(trace, 'Pauschaler Saugverlust', 'Hᵥ,S = Anteil/100 · Hᵥ,D', `${n(suctionPercent)} / 100 · ${n(dischargeLossHead)} m`, suctionLossHead, 'm', SUCTION_LOSS_SOURCE, 'Der eingegebene Anteil ersetzt die expliziten Saugverluste.');
    addIssue(issues, 'Der prozentuale Saugverlust ersetzt die Berechnung einzelner Saugabschnitte.', 'warning');
  }

  const lossHead = pipes.reduce((sum, pipe) => sum + pipe.lossHead, suctionLossHead);
  const terms = [...pipes.map((pipe) => pipe.lossHead), suctionLossHead].filter((value) => value !== 0);
  addStep(trace, 'Modellierte Verlusthöhe', 'ΣHᵥ = Σ(Hᵥᴿ + ΣHᵥᵢ) + Hᵥ,S,pauschal', terms.map((value) => `${n(value)} m`).join(' + ') || '0 m', lossHead, 'm', PIPE_SOURCE);
  return { pipes, lossHead, lumpedSuctionHead: suctionPercent === undefined ? undefined : suctionLossHead };
}

function boundaryResult(absolutePressure: number, atmosphericPressure: number, density: number, elevation: number, velocity: number): BoundaryResult {
  const dynamicPressure = density * velocity ** 2 / 2;
  return {
    elevation, absolutePressure, gaugePressure: absolutePressure - atmosphericPressure, velocity, dynamicPressure,
    totalHead: (absolutePressure + dynamicPressure) / (density * GRAVITY) + elevation,
  };
}

function traceBoundary(trace: TraceStep[], label: string, boundary: Boundary, result: BoundaryResult, elevation: number, density: number, flow: number, solved: boolean) {
  const { absolutePressure, dynamicPressure, velocity, totalHead } = result;
  if (isTank(boundary)) addStep(trace, `${label} · Geschwindigkeit`, 'v ≈ 0', 'Bilanzgrenze an freier Behälteroberfläche', velocity, 'm/s', ENERGY_SOURCE);
  else addStep(trace, `${label} · Geschwindigkeit`, 'v = Q/A', `${n(flow)} m³/s / ${n(boundary.area!)} m²`, velocity, 'm/s', ENERGY_SOURCE);

  if (!solved && (boundary.kind === 'open-tank' || boundary.kind === 'free-jet')) {
    addStep(trace, `${label} · Absolutdruck`, 'pₐᵦₛ = pₐₜₘ', `${n(absolutePressure)} Pa`, absolutePressure, 'Pa', ENERGY_SOURCE);
  } else if (!solved && boundary.pressureReference === 'gauge') {
    addStep(trace, `${label} · Absolutdruck`, 'pₐᵦₛ = pᵣₑₗ + pₐₜₘ', `${n(result.gaugePressure)} Pa + ${n(absolutePressure - result.gaugePressure)} Pa`, absolutePressure, 'Pa', ENERGY_SOURCE);
  }
  addStep(trace, `${label} · Dynamischer Druck`, 'p_dyn = ρ·v²/2', `${n(density)} kg/m³ · (${n(velocity)} m/s)²/2`, dynamicPressure, 'Pa', ENERGY_SOURCE);
  addStep(trace, `${label} · Totalenergiehöhe`, 'h_tot = pₐᵦₛ/(ρ·g) + v²/(2·g) + z', `${n(absolutePressure)} Pa / (${n(density)} kg/m³ · ${GRAVITY} m/s²) + (${n(velocity)} m/s)²/(2 · ${GRAVITY} m/s²) + ${n(elevation)} m`, totalHead, 'm', ENERGY_SOURCE, 'Auf Absolutdruck bezogene Energiehöhe.');
}

export function calculateSystem(project: HydraulicProject): SystemAnalysis {
  const issues: AnalysisIssue[] = [];
  const trace: TraceStep[] = [];
  const { fluid, flow, layout, target, specifiedHead } = project;
  const { density, atmosphericPressure, vaporPressure } = fluid;
  const viscosity = resolveViscosity(fluid);

  const closedLoop = layout === 'closed-loop';
  if (!isNonNegative(flow)) addIssue(issues, 'Gib einen Volumenstrom Q ab 0 ein.', inputSeverity(flow), 'flow');
  if (!isPositive(density)) addIssue(issues, 'Gib eine positive Dichte ρ ein.', inputSeverity(density), 'fluid.density');
  if (!isPositive(fluid.viscosity)) addIssue(issues, 'Gib eine positive Viskosität ein.', inputSeverity(fluid.viscosity), 'fluid.viscosity');
  else if (isPositive(density) && !viscosity) addIssue(issues, 'Dichte und Viskosität liegen ausserhalb des berechenbaren Zahlenbereichs.', 'error', 'fluid.density', 'fluid.viscosity');
  if ((!closedLoop || project.loopReference) && !isPositive(atmosphericPressure)) addIssue(issues, 'Gib einen positiven absoluten Atmosphärendruck ein.', closedLoop ? 'warning' : inputSeverity(atmosphericPressure), 'fluid.atmosphericPressure');
  if (vaporPressure !== undefined && !isNonNegative(vaporPressure)) addIssue(issues, 'Der Dampfdruck muss absolut und nichtnegativ sein.', 'warning', 'fluid.vaporPressure');
  if (target !== 'head' && !isNumeric(specifiedHead)) addIssue(issues, 'Gib die vorgegebene Förderhöhe H ein.', inputSeverity(specifiedHead), 'specifiedHead');
  if (closedLoop && (target === 'inlet-pressure' || target === 'outlet-pressure')) {
    addIssue(issues, 'Im geschlossenen Umlauf fällt die Druckdifferenz am gemeinsamen Bilanzpunkt weg. Wähle Förderhöhe oder Druckverlust.', 'error', 'target');
  }
  if (fluid.solidsFraction !== undefined && (!isNonNegative(fluid.solidsFraction) || fluid.solidsFraction > 1)) {
    addIssue(issues, 'Die Feststoffkonzentration muss zwischen 0 % und 100 % liegen.', 'warning', 'fluid.solidsFraction');
  } else if (fluid.solidsFraction) {
    addIssue(issues, 'Feststoffe werden in dieser Berechnung nur über die eingegebenen Mediumswerte berücksichtigt. Die Gleichungen setzen eine einphasige Newtonsche Flüssigkeit voraus.', 'warning');
  }
  const atmosphere = isPositive(atmosphericPressure) ? atmosphericPressure : 0;
  const datum = { elevation: 0, pressureAbsolute: 0, velocity: 0 };
  const inletBoundary = closedLoop ? project.loopBoundary ?? { kind: 'pipe-section', pressureReference: 'absolute' } : project.inlet;
  const knownFlow = isNonNegative(flow) ? flow : 0;
  const loopIssues: AnalysisIssue[] = [];
  const loopData = closedLoop && project.loopReference ? readBoundary(inletBoundary, 'loop', knownFlow, atmosphere, false, loopIssues) : undefined;
  const usesReference = !closedLoop || Boolean(loopData && !loopIssues.length && atmosphere > 0);
  issues.push(...loopIssues.map((issue) => ({ ...issue, severity: 'warning' as const })));
  const inletData = closedLoop ? usesReference ? loopData : datum : readBoundary(inletBoundary, 'inlet', knownFlow, atmosphere, target === 'inlet-pressure', issues);
  const outletData = closedLoop ? inletData : readBoundary(project.outlet, 'outlet', knownFlow, atmosphere, target === 'outlet-pressure', issues);
  if (!isNonNegative(flow) || !isPositive(density) || !viscosity) return { issues };
  if (!inletData || !outletData || issues.some(blocksCalculation)) return { issues };

  const rhoG = density * GRAVITY;
  const resistanceIssues: AnalysisIssue[] = [];
  const resistanceTrace: TraceStep[] = [];
  const resistance = calculateResistance(project, { flow, kinematicViscosity: viscosity.kinematic, rhoG, issues: resistanceIssues, trace: resistanceTrace });
  const validResistance = resistance && !resistanceIssues.some(blocksCalculation)
    && resistanceTrace.every(({ value }) => Number.isFinite(value)) && Number.isFinite(resistance.lossHead);
  if (validResistance) {
    issues.push(...resistanceIssues);
    trace.push(...resistanceTrace);
  } else if (target === 'loss') {
    addIssue(issues, 'Das Widerstandsmodell ist unvollständig oder ungültig. Der Gesamtverlust wird allein aus der Energiebilanz ermittelt.', 'warning');
    issues.push(...resistanceIssues.map(({ message }) => ({ severity: 'warning' as const, message })));
  } else {
    issues.push(...resistanceIssues);
    if (!issues.some(blocksCalculation)) addIssue(issues, 'Das Widerstandsmodell ergibt einen numerisch ungültigen Verlust.');
    return { issues };
  }

  const geodeticHead = outletData.elevation - inletData.elevation;
  const velocityHead = (outletData.velocity ** 2 - inletData.velocity ** 2) / (2 * GRAVITY);
  const modelledLossHead = validResistance ? resistance.lossHead : undefined;
  const { pressureAbsolute: inletGiven } = inletData;
  const { pressureAbsolute: outletGiven } = outletData;
  let inletAbsolute = inletGiven!;
  let outletAbsolute = outletGiven!;
  if (target === 'outlet-pressure' || target === 'inlet-pressure') {
    const knownLossHead = modelledLossHead!;
    const remainingHead = specifiedHead! - geodeticHead - velocityHead - knownLossHead;
    const pressureDifference = rhoG * remainingHead;
    const solveOutlet = target === 'outlet-pressure';
    if (solveOutlet) outletAbsolute = inletAbsolute + pressureDifference;
    else inletAbsolute = outletAbsolute - pressureDifference;
    const otherPressure = solveOutlet ? inletAbsolute : outletAbsolute;
    addStep(trace, solveOutlet ? 'Gesuchter Austrittsdruck' : 'Gesuchter Eintrittsdruck',
      solveOutlet ? 'pₐ = pₑ + ρ·g·(H − Δz − ΔHᵥₑₗ − ΣHᵥ)' : 'pₑ = pₐ − ρ·g·(H − Δz − ΔHᵥₑₗ − ΣHᵥ)',
      `${n(otherPressure)} Pa ${solveOutlet ? '+' : '−'} ${n(rhoG)} N/m³ · (${n(specifiedHead!)} m − ${n(geodeticHead)} m − ${n(velocityHead)} m − ${n(knownLossHead)} m)`,
      solveOutlet ? outletAbsolute : inletAbsolute, 'Pa', ENERGY_SOURCE, 'Ergebnis als Absolutdruck.');
  }
  if (!isNonNegative(inletAbsolute) || !isNonNegative(outletAbsolute)) {
    addIssue(issues, 'Die Energiebilanz ergibt einen negativen oder numerisch ungültigen Absolutdruck.', 'error', 'specifiedHead');
    return { issues };
  }

  const pressureHead = (outletAbsolute - inletAbsolute) / rhoG;
  const staticHead = geodeticHead + pressureHead;
  let lossHead = modelledLossHead ?? 0;
  if (target === 'loss') {
    lossHead = specifiedHead! - (staticHead + velocityHead);
    const tolerance = Number.EPSILON * 8 * Math.max(Math.abs(specifiedHead!), Math.abs(staticHead), Math.abs(velocityHead));
    if (lossHead < -tolerance) {
      addIssue(issues, 'Aus der vorgegebenen Förderhöhe folgt eine negative Verlusthöhe. Die Energiebilanz ist mit passiven Verlusten nicht möglich.', 'error', 'specifiedHead');
      return { issues };
    }
    lossHead = Math.max(0, lossHead);
    if (modelledLossHead !== undefined && Math.abs(lossHead - modelledLossHead) > tolerance) {
      addIssue(issues, 'Der aus der Energiebilanz abgeleitete Gesamtverlust weicht von den modellierten Widerständen ab.', 'warning');
    }
    addStep(trace, 'Gesuchte Gesamtverlusthöhe', 'ΣHᵥ = H − H_stat − ΔHᵥₑₗ', `${n(specifiedHead!)} m − ${n(staticHead)} m − ${n(velocityHead)} m`, lossHead, 'm', ENERGY_SOURCE);
  }

  const inlet = usesReference ? boundaryResult(inletAbsolute, atmosphere, density, inletData.elevation, inletData.velocity) : undefined;
  const outlet = usesReference ? boundaryResult(outletAbsolute, atmosphere, density, outletData.elevation, outletData.velocity) : undefined;
  const dynamicHead = velocityHead + lossHead;
  const head = staticHead + dynamicHead;
  const pressureLoss = rhoG * lossHead;
  const massFlow = density * flow;
  if (usesReference && isNonNegative(vaporPressure) && Math.min(inletAbsolute, outletAbsolute) <= vaporPressure) {
    addIssue(issues, 'An mindestens einer Bilanzgrenze erreicht oder unterschreitet der statische Absolutdruck den Dampfdruck.', 'critical');
  }
  if (head < 0) addIssue(issues, 'Die erforderliche Förderhöhe ist negativ. Für den vorgegebenen Volumenstrom ist ein Energieabbau erforderlich.', 'warning');

  const densityInput = `${n(density)} kg/m³`;
  if (fluid.viscosityKind === 'dynamic') {
    addStep(trace, 'Kinematische Viskosität', 'ν = μ/ρ', `${n(viscosity.dynamic)} Pa·s / ${densityInput}`, viscosity.kinematic, 'm²/s', PIPE_SOURCE);
  } else {
    addStep(trace, 'Dynamische Viskosität', 'μ = ν·ρ', `${n(viscosity.kinematic)} m²/s · ${densityInput}`, viscosity.dynamic, 'Pa·s', PIPE_SOURCE);
  }
  addStep(trace, 'Massenstrom', 'ṁ = ρ·Q', `${densityInput} · ${n(flow)} m³/s`, massFlow, 'kg/s', ENERGY_SOURCE);
  if (inlet) traceBoundary(trace, closedLoop ? 'Gemeinsamer Bilanzpunkt' : 'Eintritt', inletBoundary, inlet, inletData.elevation, density, flow, target === 'inlet-pressure');
  if (!closedLoop && outlet) traceBoundary(trace, 'Austritt', project.outlet, outlet, outletData.elevation, density, flow, target === 'outlet-pressure');
  addStep(trace, 'Geodätischer Anteil', 'Δz = zₐ − zₑ', `${n(outletData.elevation)} m − ${n(inletData.elevation)} m`, geodeticHead, 'm', ENERGY_SOURCE);
  addStep(trace, 'Druckhöhe', 'ΔHₚ = (pₐ − pₑ)/(ρ·g)', `(${n(outletAbsolute)} Pa − ${n(inletAbsolute)} Pa) / (${densityInput} · ${GRAVITY} m/s²)`, pressureHead, 'm', ENERGY_SOURCE);
  addStep(trace, 'Geschwindigkeitshöhendifferenz', 'ΔHᵥₑₗ = (vₐ² − vₑ²)/(2·g)', `((${n(outletData.velocity)} m/s)² − (${n(inletData.velocity)} m/s)²) / (2 · ${GRAVITY} m/s²)`, velocityHead, 'm', ENERGY_SOURCE);
  addStep(trace, 'Statische Förderhöhe', 'H_stat = Δz + ΔHₚ', `${n(geodeticHead)} m + ${n(pressureHead)} m`, staticHead, 'm', ENERGY_SOURCE);
  addStep(trace, 'Dynamische Förderhöhe', 'H_dyn = ΔHᵥₑₗ + ΣHᵥ', `${n(velocityHead)} m + ${n(lossHead)} m`, dynamicHead, 'm', ENERGY_SOURCE);
  addStep(trace, 'Druckverlust', 'Δpᵥ = ρ·g·ΣHᵥ', `${densityInput} · ${GRAVITY} m/s² · ${n(lossHead)} m`, pressureLoss, 'Pa', ENERGY_SOURCE);
  addStep(trace, 'Anlagenförderhöhe', 'H_A = H_stat + H_dyn', `${n(staticHead)} m + ${n(dynamicHead)} m`, head, 'm', ENERGY_SOURCE, 'Stationäre Energiebilanz bei gleichbleibender Dichte.');

  const targetValue = target === 'head' ? head : target === 'loss' ? pressureLoss : target === 'inlet-pressure' ? inletAbsolute : outletAbsolute;
  const targetUnit = target === 'head' ? 'm' : 'Pa';
  const result: SystemResult = {
    target, targetValue, targetUnit, flow, density, massFlow, dynamicViscosity: viscosity.dynamic, kinematicViscosity: viscosity.kinematic,
    geodeticHead, pressureHead, velocityHead, staticHead, dynamicHead, head, lossHead, pressureLoss, modelledLossHead,
    lumpedSuctionHead: validResistance ? resistance.lumpedSuctionHead : undefined,
    inlet, outlet, pipes: validResistance ? resistance.pipes : [], trace,
  };

  if (trace.some(({ value }) => !Number.isFinite(value)) || ![targetValue, ...Object.values(inlet ?? {}), ...Object.values(outlet ?? {})].every(Number.isFinite)) {
    addIssue(issues, 'Die Eingaben führen zu einem numerisch ungültigen Ergebnis. Prüfe Grössenordnungen und Einheiten.');
    return { issues };
  }
  return { issues, result };
}
