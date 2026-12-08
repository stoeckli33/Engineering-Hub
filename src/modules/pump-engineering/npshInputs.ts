import { resolveGeodeticElevation } from '../../hydraulics/elevation';
import { effectivePipeDiameter } from '../../hydraulics/pipeReferenceValues';
import { absolutePressure, circularArea, pressureFromAbsolute, suctionLossBreakdownAt, type SystemResult } from './hydraulics';
import { isLumpedSuctionActive, type HydraulicProject, type NpshField, type NpshSettings, type PressureReference } from './model';
import type { NpshInput } from './npshCalculation';
import type { PointSource, PumpSources } from './PumpCalculationParts';
import { interpolateCurve, type CurvePoint } from './pumpCharacteristics';
import { waterAt20C } from './referenceData';
import { finite } from './units';
import { waterVapourPressure } from './waterSaturation';

type Fallbacks = Partial<Record<NpshField, number>>;
export type InletKind = NonNullable<NpshSettings['inletKind']>;
export interface NpshContext {
  project: HydraulicProject;
  sources: PumpSources;
  requiredCurve: readonly CurvePoint[];
  plantResult?: SystemResult;
  individualSuctionRequired?: boolean;
}

function volumeAt(sources: PumpSources, source: PointSource, projectFlow?: number) {
  if (source === 'manual') return undefined;
  return sources[source]?.flow ?? (source === 'soll' ? projectFlow : undefined);
}

export function resolveNpshInputs({ project, sources, requiredCurve, plantResult, individualSuctionRequired }: NpshContext, settings: NpshSettings) {
  const overrides = settings.overrides ?? {};
  const overridden = (key: NpshField) => Object.hasOwn(overrides, key);
  const value = (key: NpshField, fallback?: number) => overridden(key) ? overrides[key] ?? undefined : fallback;
  const automaticSource: 'ist' | 'soll' = sources.ist ? 'ist' : 'soll';
  const source = settings.source ?? automaticSource;
  const method = settings.method ?? 'inlet';
  const fromInlet = method === 'inlet';
  const boundary = project.layout === 'open-path' ? project.inlet : project.loopReference ? project.loopBoundary : undefined;
  const boundaryKind = boundary?.kind === 'closed-tank' || boundary?.kind === 'open-tank' ? boundary.kind : 'pipe-section';
  const kind = settings.inletKind ?? boundaryKind;
  const openTank = fromInlet && kind === 'open-tank';
  const projectInlet = boundaryKind === kind ? boundary : undefined;
  const reference = openTank ? 'absolute' : settings.pressureReference ?? 'absolute';
  const projectHasSolids = project.fluid.solidsFraction !== undefined && project.fluid.solidsFraction !== 0;
  const pureWater = /^wasser(?:\s*\(\s*[+-]?\d+(?:[,.]\d+)?\s*°\s*c\s*\))?$/i.test(project.fluid.name.trim());
  const automaticMedium = pureWater && !projectHasSolids ? 'water' : 'other';
  const medium = settings.medium ?? automaticMedium;
  const baseFlow = volumeAt(sources, source, project.flow);
  const flow = value('flow', baseFlow);
  const hasFlow = finite(flow) && flow >= 0;
  const density = value('density', project.fluid.density);
  const temperature = value('temperature', project.fluid.temperature);
  const atmosphere = value('atmosphere', project.fluid.atmosphericPressure);
  const vapourFallback = medium === 'water' ? waterVapourPressure(temperature)
    : automaticMedium === 'other' && project.fluid.vaporPressure !== waterAt20C.vaporPressure ? project.fluid.vaporPressure : undefined;

  const elevation = resolveGeodeticElevation(project);
  const inletHeight = projectInlet && (project.layout === 'open-path' ? elevation.inletElevation : projectInlet.elevation);
  const flangeHeight = elevation.suctionFlangeElevation;
  const automaticHeight = finite(inletHeight) && finite(flangeHeight) ? inletHeight - flangeHeight : undefined;

  const suctionPipes = project.pipes.filter(({ enabled, side }) => enabled && side === 'suction');
  const diameterAt = (index: number) => {
    const pipe = suctionPipes.at(index);
    return pipe && !individualSuctionRequired ? effectivePipeDiameter(pipe) : undefined;
  };
  const sectionArea = (diameter: number | undefined) => finite(diameter) && diameter > 0 ? circularArea(diameter) : undefined;
  const inletArea = projectInlet?.area ?? sectionArea(diameterAt(0));
  const flangeArea = sectionArea(diameterAt(-1));
  const area = value('area', inletArea);
  const speed = (q: number | undefined, crossSection: number | undefined) => finite(q) && q >= 0 && finite(crossSection) && crossSection > 0
    ? q / crossSection : undefined;
  const velocityAt = (q: number | undefined) => kind === 'pipe-section' ? speed(q, area) : 0;
  const flangeVelocity = speed(flow, flangeArea);

  const resolvesPressure = project.layout === 'open-path' && project.target === 'inlet-pressure' && !!projectInlet;
  const solvedInletPressure = resolvesPressure && flow === plantResult?.flow ? plantResult?.inlet?.absolutePressure : undefined;
  const inletPressure = resolvesPressure ? solvedInletPressure : projectInlet?.pressure;
  const inletReference = resolvesPressure ? 'absolute' : projectInlet?.pressureReference;
  const lumped = isLumpedSuctionActive(project.resistance);
  const atFlange = projectInlet?.kind === 'pipe-section' && suctionPipes.length === 0 && automaticHeight === 0
    && project.resistance.mode === 'sections' && !lumped && !individualSuctionRequired;
  const pressureAt = (target: PressureReference) => !finite(inletPressure) ? undefined
    : target === inletReference ? inletPressure
      : finite(atmosphere) && atmosphere > 0 && inletReference
        ? pressureFromAbsolute(absolutePressure(inletPressure, inletReference, atmosphere), target, atmosphere) : undefined;
  const pressureKey: NpshField = fromInlet ? `inletPressure-${reference}` : `flangePressure-${reference}`;
  const velocityKey: NpshField = fromInlet ? 'inletVelocity' : 'flangeVelocity';

  const suctionFluid = { ...project.fluid, density };
  const lossModelAvailable = !individualSuctionRequired && project.resistance.mode === 'sections';
  const suctionLoss = (q: number) => lossModelAvailable ? suctionLossBreakdownAt(project, q, suctionFluid) : undefined;
  const breakdown = fromInlet && hasFlow ? suctionLoss(flow) : undefined;
  const pipeLoss = value('pipeLoss', breakdown?.pipe);
  const fittingLoss = value('fittingLoss', breakdown?.fittings);
  const editedBreakdown = overridden('pipeLoss') || overridden('fittingLoss');
  const invalidBreakdown = fromInlet && !lumped && !overridden('loss')
    && [pipeLoss, fittingLoss].some((part) => part !== undefined && (!finite(part) || part < 0));
  const total = !lumped && editedBreakdown ? (pipeLoss === undefined || fittingLoss === undefined ? undefined : pipeLoss + fittingLoss) : breakdown?.total;
  const manufacturerValue = !hasFlow ? undefined : interpolateCurve(requiredCurve, flow)
    ?? (source !== 'manual' && flow === sources[source]?.flow ? sources[source]?.required : undefined);
  const fallback: Fallbacks = {
    flow: baseFlow, density: project.fluid.density, temperature: project.fluid.temperature, atmosphere: project.fluid.atmosphericPressure,
    vapour: vapourFallback, 'inletPressure-absolute': openTank ? project.fluid.atmosphericPressure : pressureAt('absolute'), 'inletPressure-gauge': pressureAt('gauge'),
    'flangePressure-absolute': atFlange ? pressureAt('absolute') : undefined, 'flangePressure-gauge': atFlange ? pressureAt('gauge') : undefined,
    inletVelocity: velocityAt(flow), flangeVelocity: atFlange ? velocityAt(flow) : flangeVelocity, area: inletArea, heightDifference: automaticHeight,
    loss: total, pipeLoss: breakdown?.pipe, fittingLoss: breakdown?.fittings, required: manufacturerValue,
  };

  const input: NpshInput = {
    method, density, atmosphere, pressureReference: reference, pressure: value(pressureKey, fallback[pressureKey]),
    vapour: value('vapour', vapourFallback), velocity: value(velocityKey, fallback[velocityKey]), inletHeight, flangeHeight,
    heightDifference: value('heightDifference', automaticHeight), suctionLoss: value('loss', total),
    required: value('required', manufacturerValue), referenceOffset: project.npshReferenceOffset,
  };
  const fixedLoss = project.pipes.some((pipe) => pipe.enabled && pipe.side === (lumped ? 'discharge' : 'suction') && pipe.fittings.some((element) =>
    element.enabled && (element.method === 'pressure' || (element.method === 'head' && element.referenceFlow === undefined)) && element.value !== 0));
  const canSample = fromInlet && (!resolvesPressure || openTank || overridden(pressureKey))
    && finite(velocityAt(0)) && !overridden('inletVelocity') && lossModelAvailable && !overridden('loss') && (lumped || !editedBreakdown) && !fixedLoss;
  const atFlow = canSample ? (q: number): NpshInput => ({ ...input, velocity: velocityAt(q), suctionLoss: suctionLoss(q)?.total, required: undefined }) : undefined;

  return { source, automaticSource, kind, medium, openTank, pressureKey, velocityKey, flow, input, fallback, atFlow,
    lumped, invalidBreakdown, overridden, value: (key: NpshField) => value(key, fallback[key]) };
}

export function restoreNpshLinks(context: NpshContext, settings: NpshSettings): NpshSettings {
  const canAdoptFlow = finite(volumeAt(context.sources, context.sources.ist ? 'ist' : 'soll', context.project.flow));
  let restored: NpshSettings = {
    ...settings, medium: context.project.fluid.name.trim() ? undefined : settings.medium,
    source: settings.source === 'manual' && canAdoptFlow ? undefined : settings.source,
  };
  // Resolving again after direct inputs have been restored catches dependent fields such as losses and NPSH required.
  for (let pass = 0; pass < 2; pass++) {
    const { fallback } = resolveNpshInputs(context, restored);
    const overrides = { ...restored.overrides };
    for (const key of Object.keys(overrides) as NpshField[]) if (finite(fallback[key])) delete overrides[key];
    restored = { ...restored, overrides };
  }
  return restored;
}
