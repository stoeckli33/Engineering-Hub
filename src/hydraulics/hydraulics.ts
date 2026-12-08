import { isLumpedSuctionActive, type Boundary, type HydraulicProject, type LossElement, type PipeSegment } from './model';
import { diagramPath } from './diagram';
import { resolveGeodeticElevation } from './elevation';
import { findAdjacentReferencePipe, resolveReferenceFitting } from './fittingReferenceValues';
import { effectivePipeDiameter, effectivePipeRoughness } from './pipeReferenceValues';
import { lossCatalog } from './referenceData';
import { formatNumber as n, gravity as GRAVITY } from './units';
import { absolutePressure, circularArea, darcyFrictionFactor, flowVelocity, LAMINAR_LIMIT, massFlowRate, pressureDropAtFlow,
  reynoldsNumber, TURBULENT_LIMIT, valvePressureDrop, velocityHead as kineticHead,
  contractionZeta, craneFriction, craneRoughness, cvPerKv, darbyTurbulentZeta, fittingHeadWithLaminarTerm,
  hooperTurbulentZeta, standardWaterDensity } from './hydraulicPrimitives';

const ENERGY_SOURCE = 'TU Graz, Auslegung von Pumpen und Anlagen, S. 64 und 74–76';
const PIPE_SOURCE = 'KSB, Auslegung von Kreiselpumpen, S. 18–24';
const COLEBROOK_SOURCE = 'TU Graz, Berechnungen, Beispiele und Lösungen, Beispiel 18 und Colebrook (1939)';
const DIFFUSER_SOURCE = 'TU Graz, Berechnungen, Beispiele und Lösungen, Beispiel 1 (PDF-S. 59)';
const SUCTION_LOSS_SOURCE = 'TU Graz, Berechnungen, Beispiele und Lösungen, Beispiel 5 (PDF-S. 69)';
const VALVE_SOURCE = 'Spirax Sarco, Control Valve Sizing for Water Systems';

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
  category?: 'valve' | 'fitting';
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
  fittingLossHead: number;
  valveLossHead: number;
  formLossHead: number;
  fittingZeta: number | null;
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

export { absolutePressure, circularArea, colebrookFrictionFactor, darcyFrictionFactor, pressureFromAbsolute } from './hydraulicPrimitives';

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
  const { issues, trace, flow, rhoG, kinematicViscosity } = context;
  const firstStep = trace.length;
  const { count, method, value, reference, referenceSize, outletArea, referenceFlow,
    sizeCoefficient, nominalSizeInches, laminarCoefficient, coneAngle } = fitting;
  const geometryOnly = method === 'sudden-expansion' || method === 'contraction' || method === 'gradual-expansion';
  const name = fitting.name.trim() || fitting.kind;
  const field = `fitting.${fitting.id}`;
  if (!isPositive(count) || !Number.isSafeInteger(count)) {
    addIssue(issues, `${name}: die Anzahl muss eine positive ganze Zahl sein.`, inputSeverity(count), `${field}.count`);
    return undefined;
  }
  const flowCoefficient = method === 'kv' || method === 'cv' || method === 'valve-position';
  if (!geometryOnly && !(flowCoefficient ? isPositive(value) : isNonNegative(value))) {
    if (flowCoefficient) {
      addIssue(issues, `${name}: der Durchflusskoeffizient muss grösser als null sein.`, inputSeverity(value), `${field}.value`);
      return undefined;
    }
    addIssue(issues, `${name}: ein nichtnegativer Verlustwert oder Gütegrad ist erforderlich.`, inputSeverity(value), `${field}.value`);
    return undefined;
  }
  if (reference !== 'pipe' && !isPositive(referenceSize)) {
    addIssue(issues, `${name}: gib einen positiven Bezugsdurchmesser oder -querschnitt ein.`, inputSeverity(fitting.referenceSize), `${field}.referenceSize`);
    return undefined;
  }

  const area = reference === 'pipe' ? pipeArea : reference === 'diameter' ? circularArea(referenceSize!) : referenceSize!;
  const velocity = flowVelocity(flow, area);
  const velocityHead = kineticHead(velocity);
  if (!isPositive(area) || !Number.isFinite(velocityHead)) {
    addIssue(issues, `${name}: der Bezugsquerschnitt führt zu einer ungültigen Geschwindigkeit.`, 'error', `${field}.referenceSize`);
    return undefined;
  }
  const source = fitting.source.trim();
  if (!source && !geometryOnly) addIssue(issues, `${name}: für den eingegebenen Verlustwert fehlt die Quellenangabe.`, 'warning');
  const referenceDescription = reference === 'pipe' ? `Rohrinnendurchmesser ${n(pipeDiameter)} m` : 'individuelle Bezugsfläche';
  addStep(trace, `${name} · Bezugsgeschwindigkeit`, 'vᵢ = Q/Aᵢ', `${n(flow)} m³/s / ${n(area)} m²`, velocity, 'm/s', ENERGY_SOURCE, referenceDescription);

  let lossHead: number;
  let zeta: number | null = null;
  let formula: string;
  let substitution: string;
  let assumption = '';
  let formulaSource = PIPE_SOURCE;
  const entered = value ?? 0;
  switch (method) {
    case 'zeta':
      zeta = entered;
      lossHead = count * zeta * velocityHead;
      formula = 'Hᵥᵢ = Nᵢ · ζᵢ · vᵢ²/(2·g)';
      substitution = `${count} · ${n(zeta)} · (${n(velocity)} m/s)² / (2 · ${GRAVITY} m/s²)`;
      break;
    case 'pressure':
      lossHead = count * entered / rhoG;
      formula = 'Hᵥᵢ = Anzahl · Δpᵥᵢ/(ρ·g)';
      substitution = `${count} · ${n(entered)} Pa / (${n(rhoG)} N/m³)`;
      break;
    case 'head':
      if (referenceFlow !== undefined && !isPositive(referenceFlow)) {
        addIssue(issues, `${name}: der Referenzvolumenstrom muss grösser als null sein.`, 'error', `${field}.referenceFlow`);
        return undefined;
      }
      lossHead = referenceFlow === undefined ? count * entered : count * pressureDropAtFlow(flow, referenceFlow, entered);
      formula = referenceFlow === undefined ? 'Hᵥᵢ = Anzahl · Hᵥ,Einzel' : 'Hᵥᵢ = N · Hᵥ,ref · (Q/Q_ref)²';
      substitution = `${count} · ${n(entered)} m${referenceFlow === undefined ? '' : ` · (${n(flow)} m³/s / (${n(referenceFlow)} m³/s))²`}`;
      if (referenceFlow !== undefined) assumption = ' Quadratische Skalierung bei gleichbleibender Geräteeinstellung und gleichem Medium.';
      break;
    case 'coefficient':
      formulaSource = DIFFUSER_SOURCE;
      lossHead = count * entered * flow ** 2;
      formula = 'Hᵥᵢ = Anzahl · K · Q²';
      substitution = `${count} · ${n(entered)} m/(m³/s)² · (${n(flow)} m³/s)²`;
      break;
    case 'valve-position': {
      const { opening, valveCharacteristic, rangeability } = fitting;
      if (!isPositive(opening) || opening > 1 || !valveCharacteristic
        || (valveCharacteristic === 'equal-percentage' && (!isPositive(rangeability) || rangeability <= 1))) {
        addIssue(issues, `${name}: gib eine Öffnung über 0 bis 100 % und die Herstellerkennlinie ein. Gleichprozentige Kennlinien benötigen R > 1.`, 'error',
          `${field}.opening`, `${field}.valveCharacteristic`, `${field}.rangeability`);
        return undefined;
      }
      const fraction = valveCharacteristic === 'linear' ? opening : rangeability! ** (opening - 1);
      const kv = entered * fraction;
      lossHead = count * valvePressureDrop(flow, rhoG / GRAVITY, kv, 'kv') / rhoG;
      formulaSource = VALVE_SOURCE;
      formula = 'Kᵥ = Kᵥₛ · f(x), Hᵥᵢ = N · 10⁵ Pa · (ρ/ρ_W) · (Q_m³/h/Kᵥ)² / (ρ·g)';
      substitution = `Kᵥ = ${n(entered)} · ${n(fraction)} = ${n(kv)} m³/h, Q = ${n(flow * 3600)} m³/h, N = ${count}`;
      assumption = valveCharacteristic === 'linear' ? ' Lineare inhärente Kennlinie f(x) = x.' : ' Gleichprozentige inhärente Kennlinie f(x) = R^(x−1).';
      break;
    }
    case 'kv':
    case 'cv': {
      formulaSource = VALVE_SOURCE;
      const density = rhoG / GRAVITY;
      const kv = method === 'cv' ? entered / cvPerKv : entered;
      lossHead = count * valvePressureDrop(flow, density, entered, method) / rhoG;
      formula = 'Hᵥᵢ = N · 10⁵ Pa · (ρ/ρ_W) · (Q_m³/h/K_v)² / (ρ·g)';
      substitution = `${count} · 10⁵ Pa · (${n(density)} / ${standardWaterDensity}) · (${n(flow * 3600)} / ${n(kv)})² / (${n(rhoG)} N/m³)`;
      assumption = method === 'cv' ? ` Cᵥ (US) wird über Kᵥ = Cᵥ/${cvPerKv} umgerechnet. Gültig für inkompressible Strömung ohne Durchflussbegrenzung.`
        : ' Gültig für inkompressible Strömung ohne Durchflussbegrenzung.';
      break;
    }
    case 'pressure-at-flow':
      if (!isPositive(referenceFlow)) {
        addIssue(issues, `${name}: der Referenzvolumenstrom muss grösser als null sein.`, inputSeverity(referenceFlow), `${field}.referenceFlow`);
        return undefined;
      }
      lossHead = count * pressureDropAtFlow(flow, referenceFlow, entered) / rhoG;
      formula = 'Hᵥᵢ = N · Δp_ref · (Q/Q_ref)² / (ρ·g)';
      substitution = `${count} · ${n(entered)} Pa · (${n(flow)} m³/s / (${n(referenceFlow)} m³/s))² / (${n(rhoG)} N/m³)`;
      assumption = ' Der Druckverlust skaliert quadratisch bei gleichbleibender Geräteeinstellung und gleichem Medium.';
      break;
    case 'crane': {
      const diameter = Math.sqrt(4 * area / Math.PI);
      if (diameter <= craneRoughness) {
        addIssue(issues, `${name}: der Bezugsdurchmesser muss grösser als die Crane-Referenzrauheit sein.`, 'error', `${field}.referenceSize`);
        return undefined;
      }
      formulaSource = 'Crane TP-410, äquivalente Länge mit vollturbulentem Referenzwert';
      const lambda = craneFriction(diameter);
      zeta = entered * lambda;
      lossHead = count * zeta * velocityHead;
      formula = 'Hᵥᵢ = N · (L_eq/D) · λ_T · v²/(2·g)';
      substitution = `${count} · ${n(entered)} · ${n(lambda)} · (${n(velocity)} m/s)² / (2 · ${GRAVITY} m/s²)`;
      assumption = ' λ_T ist der vollturbulente Darcy-Wert für sauberen Handelsstahl, unabhängig vom λ des Rohrabschnitts.';
      break;
    }
    case 'hooper':
    case 'darby': {
      if (!isNonNegative(laminarCoefficient)) {
        addIssue(issues, `${name}: K₁ muss nichtnegativ sein.`, inputSeverity(laminarCoefficient), `${field}.laminarCoefficient`);
        return undefined;
      }
      if (method === 'darby' && (!isNonNegative(sizeCoefficient) || !isPositive(nominalSizeInches))) {
        if (!isNonNegative(sizeCoefficient)) addIssue(issues, `${name}: K_d muss nichtnegativ sein.`, inputSeverity(sizeCoefficient), `${field}.sizeCoefficient`);
        if (!isPositive(nominalSizeInches)) addIssue(issues, `${name}: die Nennweite in Zoll muss positiv sein.`, inputSeverity(nominalSizeInches), `${field}.nominalSizeInches`);
        return undefined;
      }
      const diameter = Math.sqrt(4 * area / Math.PI);
      const baseZeta = method === 'hooper' ? hooperTurbulentZeta(entered, diameter) : darbyTurbulentZeta(entered, sizeCoefficient!, nominalSizeInches!);
      lossHead = count * fittingHeadWithLaminarTerm(velocity, diameter, kinematicViscosity, laminarCoefficient, baseZeta);
      formulaSource = method === 'hooper' ? 'W. B. Hooper, 2-K-Verfahren' : 'R. Darby, 3-K-Verfahren';
      formula = 'Hᵥᵢ = N · [K_T · v²/(2·g) + K₁ · ν · v/(2·g·D)]';
      substitution = `${count} · [${n(baseZeta)} · (${n(velocity)} m/s)² / (2 · ${GRAVITY} m/s²) + ${n(laminarCoefficient)} · (${n(kinematicViscosity)} m²/s) · (${n(velocity)} m/s) / (2 · ${GRAVITY} m/s² · ${n(diameter)} m)]`;
      assumption = method === 'hooper' ? ' K_T = K_∞ · (1 + 1/D_in) mit dem Bezugsinnendurchmesser in Zoll.'
        : ' K_T = K_i · (1 + K_d/D_NPS^0.3) mit der Nennweite in Zoll.';
      break;
    }
    case 'contraction': {
      if (!isPositive(outletArea) || outletArea >= area) {
        addIssue(issues, `${name}: bei einer Verengung muss 0 < A₂ < A₁ gelten.`, inputSeverity(outletArea), `${field}.outletArea`);
        return undefined;
      }
      if (!isPositive(coneAngle) || coneAngle > Math.PI) {
        addIssue(issues, `${name}: der gesamte Öffnungswinkel muss zwischen 0° und 180° liegen, mit 0° ausgeschlossen.`, inputSeverity(coneAngle), `${field}.coneAngle`);
        return undefined;
      }
      const downstreamZeta = contractionZeta(area, outletArea, coneAngle);
      const outletVelocity = flowVelocity(flow, outletArea);
      lossHead = count * downstreamZeta * kineticHead(outletVelocity);
      formulaSource = 'Crane TP-410, konische und plötzliche Verengungen';
      formula = 'Hᵥᵢ = N · ζ₂ · v₂²/(2·g)';
      substitution = `${count} · ${n(downstreamZeta)} · (${n(outletVelocity)} m/s)² / (2 · ${GRAVITY} m/s²)`;
      assumption = ' ζ₂ bezieht sich auf den kleineren Austrittsquerschnitt A₂. Das äquivalente ζ in der Ergebnistabelle bezieht sich auf A₁.';
      break;
    }
    case 'gradual-expansion':
    case 'sudden-expansion':
    case 'diffuser': {
      if ((method === 'diffuser' && entered > 1) || !isPositive(outletArea) || outletArea <= area) {
        addIssue(issues, `${name}: der Austrittsquerschnitt muss grösser als der Eintrittsquerschnitt sein. Beim Diffusor gilt 0 ≤ ηᴅ ≤ 1.`, 'error',
          ...(entered > 1 && method === 'diffuser' ? [`${field}.value`] : []), ...(!isPositive(outletArea) || outletArea <= area ? [`${field}.outletArea`] : []));
        return undefined;
      }
      const outletVelocity = flowVelocity(flow, outletArea);
      if (method !== 'diffuser') {
        if (method === 'gradual-expansion' && (!isPositive(coneAngle) || coneAngle > Math.PI)) {
          addIssue(issues, `${name}: gib einen gesamten Öffnungswinkel über 0° bis 180° ein.`, inputSeverity(coneAngle), `${field}.coneAngle`);
          return undefined;
        }
        const factor = method === 'gradual-expansion' && coneAngle! <= Math.PI / 4 ? 2.6 * Math.sin(coneAngle! / 2) : 1;
        zeta = factor * (1 - area / outletArea) ** 2;
        lossHead = count * zeta * velocityHead;
        formula = 'Hᵥᵢ = N · C · (1 − A₁/A₂)² · v₁²/(2·g)';
        substitution = `${count} · ${n(factor)} · (1 − ${n(area)} m² / ${n(outletArea)} m²)² · (${n(velocity)} m/s)² / (2 · ${GRAVITY} m/s²)`;
        if (method === 'gradual-expansion') formulaSource = 'Crane TP-410, konische Erweiterungen';
        assumption = ' Bezogen auf die Geschwindigkeit im kleineren Eintrittsquerschnitt.';
        break;
      }
      lossHead = count * (1 - entered) * (velocity ** 2 - outletVelocity ** 2) / (2 * GRAVITY);
      formulaSource = DIFFUSER_SOURCE;
      formula = 'Hᵥᵢ = Anzahl · (1 − ηᴅ) · (v₁² − v₂²)/(2·g)';
      substitution = `${count} · (1 − ${n(entered)}) · ((${n(velocity)} m/s)² − (${n(outletVelocity)} m/s)²) / (2 · ${GRAVITY} m/s²)`;
      assumption = ' ηᴅ ist das Verhältnis der erzielten zur idealen Druckhöhenrückgewinnung bei gleichem Höhenbezug.';
      break;
    }
  }

  if ((method === 'pressure' || (method === 'head' && referenceFlow === undefined)) && lossHead > 0) {
    addIssue(issues, flow === 0
      ? `${name}: ein direkt eingegebener Verlust grösser null wird trotz Q = 0 übernommen. Prüfe, ob er für diesen Punkt gilt.`
      : `${name}: der direkt eingegebene Verlust gilt für den gewählten Berechnungspunkt. Ohne weitere Daten ist kein Volumenstromgesetz bekannt.`, 'warning');
  }
  const pressureLoss = rhoG * lossHead;
  if (![lossHead, pressureLoss].every(Number.isFinite)) {
    addIssue(issues, `${name}: der Druckverlust liegt ausserhalb des berechenbaren Zahlenbereichs.`, 'error', `${field}.value`);
    return undefined;
  }
  const valueSource = source ? `Herkunft des eingegebenen Wertes: ${source}.` : geometryOnly ? '' : 'Der eingegebene Verlustwert hat keine Quellenangabe.';
  addStep(trace, `${name} · Verlusthöhe`, formula, substitution, lossHead, 'm', formulaSource, valueSource + assumption);
  addStep(trace, `${name} · Druckverlust`, 'Δpᵥᵢ = ρ·g·Hᵥᵢ', `${n(rhoG)} N/m³ · ${n(lossHead)} m`, pressureLoss, 'Pa', PIPE_SOURCE);
  if (zeta === null && velocityHead > 0) {
    const equivalentZeta = lossHead / count / velocityHead;
    if (Number.isFinite(equivalentZeta)) {
      zeta = equivalentZeta;
      addStep(trace, `${name} · Äquivalenter Verlustbeiwert`, 'ζᵢ,eq = Hᵥᵢ/(Anzahl · vᵢ²/(2·g))', `${n(lossHead)} m / (${count} · ${n(velocityHead)} m)`, equivalentZeta, '1', PIPE_SOURCE, 'Äquivalenter Wert am berechneten Punkt.');
    }
  }
  return { id: fitting.id, name, velocity, referenceArea: area,
    referenceDiameter: reference === 'pipe' ? pipeDiameter : reference === 'diameter' ? referenceSize : undefined,
    zeta, lossHead, pressureLoss, source,
    category: fitting.componentCategory ?? (lossCatalog.find(({ id }) => id === fitting.kind)?.category === 'Ventile' ? 'valve' : 'fitting'),
    trace: trace.slice(firstStep) };
}

function calculatePipe(pipe: PipeSegment, context: CalculationContext, adjacentPipe?: PipeSegment): PipeResult | undefined {
  const { flow, kinematicViscosity, rhoG, trace, issues } = context;
  const firstStep = trace.length;
  const { length, frictionMode } = pipe;
  const diameter = effectivePipeDiameter(pipe);
  const roughness = effectivePipeRoughness(pipe);
  const name = pipe.name.trim() || pipe.id;
  const field = `pipe.${pipe.id}`;
  if (!isPositive(diameter)) addIssue(issues, `${name}: gib einen positiven Rohrinnendurchmesser D ein.`, inputSeverity(diameter), `${field}.diameter`);
  if (!isNonNegative(length)) addIssue(issues, `${name}: gib eine Rohrlänge L ab 0 ein.`, inputSeverity(length), `${field}.length`);
  if (!isPositive(diameter) || !isNonNegative(length)) return undefined;

  const area = circularArea(diameter);
  const velocity = flowVelocity(flow, area);
  const reynolds = reynoldsNumber(velocity, diameter, kinematicViscosity);
  if (![area, velocity, reynolds].every(Number.isFinite) || area <= 0) {
    addIssue(issues, `${name}: Q, D und ν führen zu einem numerisch ungültigen Strömungswert.`);
    return undefined;
  }

  const regime: PipeResult['regime'] = reynolds === 0 ? 'stagnant'
    : reynolds <= LAMINAR_LIMIT ? 'laminar'
      : reynolds < TURBULENT_LIMIT ? 'transition' : 'turbulent';
  const correlation = pipe.frictionCorrelation ?? 'colebrook';
  const churchill = frictionMode === 'auto' && correlation === 'churchill' && reynolds >= 1;
  if (regime === 'transition') addIssue(issues, `${name}: Re liegt im Übergangsbereich ${LAMINAR_LIMIT} < Re < ${TURBULENT_LIMIT}. Die Rohrreibung ist in diesem Bereich eine Näherung.`, 'warning');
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
  const frictionFactor = frictionMode === 'manual' ? pipe.frictionFactor! : darcyFrictionFactor(reynolds, relativeRoughness, correlation);
  const velocityHead = kineticHead(velocity);
  // At vanishing flow the Hagen–Poiseuille expression avoids multiplying a very large λ by a very small v².
  const laminarAuto = frictionMode === 'auto' && regime === 'laminar' && !churchill;
  const pipeLossHead = reynolds === 0 ? 0 : laminarAuto
    ? 32 * kinematicViscosity * length * velocity / (GRAVITY * diameter ** 2)
    : frictionFactor! * (length / diameter) * velocityHead;
  addStep(trace, `${name} · Strömungsquerschnitt`, 'A = π·D²/4', `π · (${n(diameter)} m)² / 4`, area, 'm²', ENERGY_SOURCE);
  addStep(trace, `${name} · Geschwindigkeit`, 'v = Q/A', `${n(flow)} m³/s / ${n(area)} m²`, velocity, 'm/s', ENERGY_SOURCE);
  addStep(trace, `${name} · Reynolds-Zahl`, 'Re = v·D/ν', `${n(velocity)} m/s · ${n(diameter)} m / (${n(kinematicViscosity)} m²/s)`, reynolds, '1', PIPE_SOURCE);
  if (frictionFactor !== null) {
    if (frictionMode === 'manual') {
      addStep(trace, `${name} · Darcy-Beiwert`, 'λ = λᵥₒᵣgegeben', n(frictionFactor), frictionFactor, '1', 'Projekteingabe');
    } else if (churchill) {
      addStep(trace, `${name} · Darcy-Beiwert`, 'λ = 8·[(8/Re)¹² + (A + B)⁻¹·⁵]¹⁄¹²',
        `Re = ${n(reynolds)}, k/D = ${n(relativeRoughness)}`, frictionFactor, '1', 'S. W. Churchill (1977)',
        'A = [−2.457·ln((7/Re)⁰·⁹ + 0.27·k/D)]¹⁶, B = (37530/Re)¹⁶.');
    } else if (laminarAuto) {
      addStep(trace, `${name} · Darcy-Beiwert`, 'λ = 64/Re', `64 / ${n(reynolds)}`, frictionFactor, '1', PIPE_SOURCE);
    } else if (regime === 'transition') {
      const lambdaLow = 64 / LAMINAR_LIMIT;
      const lambdaHigh = darcyFrictionFactor(TURBULENT_LIMIT, relativeRoughness, correlation)!;
      addStep(trace, `${name} · Darcy-Beiwert`, 'λ = λ_lam + (Re − Re_lam)/(Re_turb − Re_lam) · (λ_turb − λ_lam)', `${n(lambdaLow)} + (${n(reynolds)} − ${LAMINAR_LIMIT})/(${TURBULENT_LIMIT} − ${LAMINAR_LIMIT}) · (${n(lambdaHigh)} − ${n(lambdaLow)})`, frictionFactor, '1', 'Lineare Interpolation des Moduls', 'Näherung zwischen der laminaren Skriptgrenze und dem turbulenten Bezugswert.');
    } else if (correlation === 'colebrook') {
      addStep(trace, `${name} · Darcy-Beiwert`, '1/√λ = −2·log₁₀(k/(3.70·D) + 2.51/(Re·√λ))', `Re = ${n(reynolds)}, k/D = ${n(relativeRoughness)}`, frictionFactor, '1', COLEBROOK_SOURCE, 'Bisektion in x = 1/√λ.');
    } else if (correlation === 'haaland') {
      addStep(trace, `${name} · Darcy-Beiwert`, 'λ = [−1.8·log₁₀((k/(3.7·D))¹·¹¹ + 6.9/Re)]⁻²',
        `[−1.8·log₁₀((${n(relativeRoughness)}/3.7)¹·¹¹ + 6.9/${n(reynolds)})]⁻²`, frictionFactor, '1', 'S. E. Haaland (1983)');
    } else {
      addStep(trace, `${name} · Darcy-Beiwert`, 'λ = 0.25/[log₁₀(k/(3.7·D) + 5.74/Re⁰·⁹)]²',
        `0.25/[log₁₀(${n(relativeRoughness)}/3.7 + 5.74/${n(reynolds)}⁰·⁹)]²`, frictionFactor, '1', 'P. K. Swamee und A. K. Jain (1976)');
    }
  }

  const pipeZeta = frictionFactor === null ? null : frictionFactor * length / diameter;
  if (pipeZeta !== null) {
    addStep(trace, `${name} · Rohrverlustbeiwert`, 'ζᴿ = λ·L/D', `${n(frictionFactor!)} · ${n(length)} m / ${n(diameter)} m`, pipeZeta, '1', PIPE_SOURCE);
  }
  const pipeLossSubstitution = laminarAuto ? `32 · ${n(kinematicViscosity)} m²/s · ${n(length)} m · ${n(velocity)} m/s / (${GRAVITY} m/s² · (${n(diameter)} m)²)`
    : pipeZeta === null ? 'v = 0 m/s' : `${n(pipeZeta)} · (${n(velocity)} m/s)² / (2 · ${GRAVITY} m/s²)`;
  addStep(trace, `${name} · Rohrreibungsverlust`, laminarAuto ? 'Hᵥᴿ = 32·ν·L·v/(g·D²)' : 'Hᵥᴿ = ζᴿ·v²/(2·g)', pipeLossSubstitution, pipeLossHead, 'm', PIPE_SOURCE,
    laminarAuto ? 'Algebraische Form der laminaren Darcy-Gleichung.' : 'Bei Stillstand ist der Reibungsverlust null.');
  addStep(trace, `${name} · Rohrreibungsdruckverlust`, 'Δpᵥᴿ = ρ·g·Hᵥᴿ', `${n(rhoG)} N/m³ · ${n(pipeLossHead)} m`, rhoG * pipeLossHead, 'Pa', PIPE_SOURCE);
  const pipeTrace = trace.slice(firstStep);

  const fittings = pipe.fittings.filter((element) => element.enabled)
    .map((element) => resolveReferenceFitting(element, pipe, adjacentPipe))
    .map((element) => fittingLoss(element, diameter, area, context))
    .filter((entry) => entry !== undefined);
  const fittingLossHead = fittings.reduce((sum, fitting) => sum + fitting.lossHead, 0);
  const valveLossHead = fittings.reduce((sum, fitting) => sum + (fitting.category === 'valve' ? fitting.lossHead : 0), 0);
  const formLossHead = fittings.reduce((sum, fitting) => sum + (fitting.category === 'fitting' ? fitting.lossHead : 0), 0);
  const fittingZeta = velocityHead > 0 ? fittingLossHead / velocityHead : fittings.length === 0 ? 0 : null;
  const lossHead = pipeLossHead + fittingLossHead;
  return { id: pipe.id, name, flow, area, velocity, reynolds, regime, frictionFactor, frictionZeta: pipeZeta, pipeLossHead, fittingLossHead, valveLossHead, formLossHead, fittingZeta, lossHead,
    pressureLoss: rhoG * lossHead, fittings, trace: pipeTrace };
}

export function analyzePipe(pipe: PipeSegment, flow: number | undefined, fluid: HydraulicProject['fluid'], adjacentPipe?: PipeSegment) {
  const issues: AnalysisIssue[] = [];
  const trace: TraceStep[] = [];
  const viscosity = resolveViscosity(fluid);
  if (!pipe.enabled || !isNonNegative(flow) || !isPositive(fluid.density) || !viscosity) return { issues, trace };
  const result = calculatePipe(pipe, { flow, kinematicViscosity: viscosity.kinematic, rhoG: fluid.density * GRAVITY, issues, trace }, adjacentPipe);
  if (issues.some(blocksCalculation) || trace.some(({ value }) => !Number.isFinite(value))) return { issues, trace: [] };
  return { issues, trace, result };
}

export function suctionLossBreakdownAt(project: HydraulicProject, flow: number, fluid = project.fluid): { pipe?: number; fittings?: number; total: number } | undefined {
  const path = diagramPath(project);
  if (path && 'issue' in path) return undefined;
  if (path) project = { ...project, pipes: path.pipes };
  if (project.resistance.mode !== 'sections' || !isNonNegative(flow) || !isPositive(fluid.density)) return undefined;
  const viscosity = resolveViscosity(fluid);
  if (!viscosity) return undefined;
  const issues: AnalysisIssue[] = [];
  const context = { flow, kinematicViscosity: viscosity.kinematic, rhoG: fluid.density * GRAVITY, issues, trace: [] };
  const lumped = isLumpedSuctionActive(project.resistance);
  const active = project.pipes.filter((pipe) => pipe.enabled);
  if (usesConnectedPipeGeometry(project, active) && hasBranchingConnections(active)) return undefined;
  const selected = active.filter((pipe) => pipe.side === (lumped ? 'discharge' : 'suction'));
  if (!selected.length) return undefined;
  let pipe = 0;
  let fittings = 0;
  for (const section of selected) {
    const result = calculatePipe(section, context, findAdjacentReferencePipe(section, active));
    if (!result) return undefined;
    pipe += result.pipeLossHead;
    fittings += result.fittingLossHead;
  }
  if (issues.some(blocksCalculation) || !isNonNegative(pipe + fittings)) return undefined;
  if (!lumped) return { pipe, fittings, total: pipe + fittings };
  const total = proportionalSuctionHead(project.resistance.suctionPercent, pipe + fittings);
  return total === undefined ? undefined : { total };
}

export function suctionLossAt(project: HydraulicProject, flow: number, fluid = project.fluid) {
  return suctionLossBreakdownAt(project, flow, fluid)?.total;
}

function proportionalSuctionHead(percent: number | undefined, discharge: number) {
  if (!isNonNegative(percent)) return undefined;
  const total = (percent / 100) * discharge;
  return isNonNegative(total) ? total : undefined;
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

export function hasBranchingConnections(pipes: readonly PipeSegment[]) {
  return (['startNode', 'endNode'] as const).some((key) => {
    const nodes = pipes.filter(({ enabled }) => enabled).map((pipe) => pipe[key].trim()).filter(Boolean);
    return new Set(nodes).size < nodes.length;
  });
}

function usesConnectedPipeGeometry(project: HydraulicProject, pipes: readonly PipeSegment[]) {
  return project.elevation !== undefined || pipes.some(({ elevationChange }) => elevationChange !== undefined);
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

  const lumped = isLumpedSuctionActive(project.resistance);
  const active = project.pipes.filter((pipe) => pipe.enabled);
  if (usesConnectedPipeGeometry(project, active) && hasBranchingConnections(active)) {
    addIssue(issues, 'Die Rohrabschnitte bilden eine Verzweigung. Verwende die Berechnung paralleler Rohrleitungszweige für die zugehörigen Teilströme.', 'error', 'resistance.mode');
    return undefined;
  }
  const enabled = active.filter((pipe) => !lumped || pipe.side !== 'suction');
  checkExit(enabled, project, context);
  let dischargeLossHead = 0;
  for (const pipe of enabled) {
    const result = calculatePipe(pipe, context, findAdjacentReferencePipe(pipe, enabled));
    if (!result) continue;

    pipes.push(result);
    if (pipe.side === 'discharge') dischargeLossHead += result.lossHead;
  }

  let suctionLossHead = 0;
  if (lumped) {
    const proportional = proportionalSuctionHead(suctionPercent, dischargeLossHead);
    if (proportional === undefined || !enabled.some((pipe) => pipe.side === 'discharge')) {
      addIssue(issues, 'Ein prozentualer Saugverlust benötigt einen nichtnegativen Prozentsatz und mindestens eine aktive Druckleitung.', inputSeverity(suctionPercent), 'resistance.suctionPercent');
      return undefined;
    }
    suctionLossHead = proportional;
    addStep(trace, 'Pauschaler Saugverlust', 'Hᵥ,S = Anteil/100 · Hᵥ,D', `${n(suctionPercent!)} / 100 · ${n(dischargeLossHead)} m`, suctionLossHead, 'm', SUCTION_LOSS_SOURCE, 'Der eingegebene Anteil ersetzt die expliziten Saugverluste.');
    addIssue(issues, 'Der prozentuale Saugverlust ersetzt die Berechnung einzelner Saugabschnitte.', 'warning');
  }

  const lossHead = pipes.reduce((sum, pipe) => sum + pipe.lossHead, suctionLossHead);
  const terms = [...pipes.map((pipe) => pipe.lossHead), suctionLossHead].filter((value) => value !== 0);
  addStep(trace, 'Modellierte Verlusthöhe', lumped ? 'ΣHᵥ = Σ(Hᵥᴿ + ΣHᵥᵢ) + Hᵥ,S,pauschal' : 'ΣHᵥ = Σ(Hᵥᴿ + ΣHᵥᵢ)', terms.map((value) => `${n(value)} m`).join(' + ') || '0 m', lossHead, 'm', PIPE_SOURCE);
  return { pipes, lossHead, lumpedSuctionHead: lumped ? suctionLossHead : undefined };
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
  const path = diagramPath(project);
  if (path && 'issue' in path) return { issues: [{ message: path.issue, severity: path.pending ? 'missing' : 'error' }] };
  if (path) {
    if (project.resistance.mode !== 'sections') return { issues: [{ severity: 'error', message: 'Wähle Rohrabschnitte als Widerstandsmodell für das Anlagenschema.' }] };
    project = { ...project, layout: path.layout, pipes: path.pipes };
  }
  const issues: AnalysisIssue[] = [];
  const trace: TraceStep[] = [];
  const { fluid, flow, layout, target, specifiedHead } = project;
  const { density, atmosphericPressure, vaporPressure } = fluid;
  const viscosity = resolveViscosity(fluid);

  const closedLoop = layout === 'closed-loop';
  const heights = resolveGeodeticElevation(project);
  issues.push(...heights.issues);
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
  const inletBoundary = closedLoop ? project.loopBoundary ?? { kind: 'pipe-section', pressureReference: 'absolute' }
    : { ...project.inlet, elevation: heights.inletElevation ?? (project.elevation?.mode === 'manual' ? 0 : undefined) };
  const outletBoundary = { ...project.outlet, elevation: heights.outletElevation };
  const knownFlow = isNonNegative(flow) ? flow : 0;
  const loopIssues: AnalysisIssue[] = [];
  const loopData = closedLoop && project.loopReference ? readBoundary(inletBoundary, 'loop', knownFlow, atmosphere, false, loopIssues) : undefined;
  const usesReference = !closedLoop || Boolean(loopData && !loopIssues.length && atmosphere > 0);
  issues.push(...loopIssues.map((issue) => ({ ...issue, severity: 'warning' as const })));
  const inletData = closedLoop ? usesReference ? loopData : datum : readBoundary(inletBoundary, 'inlet', knownFlow, atmosphere, target === 'inlet-pressure', issues);
  const outletData = closedLoop ? inletData : readBoundary(outletBoundary, 'outlet', knownFlow, atmosphere, target === 'outlet-pressure', issues);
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

  const geodeticHead = heights.head ?? (outletData.elevation - inletData.elevation);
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
  const massFlow = massFlowRate(density, flow);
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
  if (!closedLoop && outlet) traceBoundary(trace, 'Austritt', outletBoundary, outlet, outletData.elevation, density, flow, target === 'outlet-pressure');
  if (!closedLoop && project.elevation?.mode === 'manual') addStep(trace, 'Geodätischer Anteil', 'Δz = H_geo,manuell', `${n(geodeticHead)} m`, geodeticHead, 'm', 'Projekteingabe');
  else addStep(trace, 'Geodätischer Anteil', 'Δz = zₐ − zₑ', `${n(outletData.elevation)} m − ${n(inletData.elevation)} m`, geodeticHead, 'm', ENERGY_SOURCE,
    heights.automatic ? 'Höhendifferenz zwischen den Bilanzgrenzen aus Rohrnetz und Anschlussversätzen.' : undefined);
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
