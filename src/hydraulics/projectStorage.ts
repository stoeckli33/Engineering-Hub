import { lossMethods, npshFields, type HydraulicProject } from './model';
import { lossCatalog } from './referenceData';
import { diagramKinds, isBoundaryNode } from './diagram';

const key = 'engineering-hub.hydraulic-project';
type Fields = Record<string, unknown>;

function record(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function choice(value: unknown, values: readonly string[]) {
  return typeof value === 'string' && values.includes(value);
}

function numbers(value: Fields, keys: readonly string[]) {
  return keys.every((key) => value[key] === undefined || (typeof value[key] === 'number' && Number.isFinite(value[key])));
}

function strings(value: Fields, keys: readonly string[]) {
  return keys.every((key) => value[key] === undefined || typeof value[key] === 'string');
}

function optionalChoice(value: unknown, values: readonly string[]) {
  return value === undefined || choice(value, values);
}

function entries(value: unknown, matches: (item: Fields) => boolean) {
  return Array.isArray(value) && value.every((item) => record(item) && matches(item));
}

function named(value: Fields) {
  return typeof value.id === 'string' && value.id.length > 0 && typeof value.name === 'string';
}

function boundary(value: unknown) {
  return record(value) && choice(value.kind, ['open-tank', 'closed-tank', 'free-jet', 'pipe-section'])
    && choice(value.pressureReference, ['absolute', 'gauge']) && numbers(value, ['elevation', 'pressure', 'area']);
}

function isFitting(item: Fields) {
  return named(item) && typeof item.enabled === 'boolean' && typeof item.source === 'string'
    && lossCatalog.some(({ id }) => id === item.kind)
    && choice(item.method, lossMethods) && choice(item.reference, ['pipe', 'diameter', 'area'])
    && (item.valveCharacteristic === undefined || choice(item.valveCharacteristic, ['linear', 'equal-percentage']))
    && strings(item, ['catalogId', 'manufacturer', 'article', 'notes'])
    && optionalChoice(item.componentCategory, ['valve', 'fitting'])
    && numbers(item, ['count', 'value', 'referenceFlow', 'referenceSize', 'outletArea', 'laminarCoefficient', 'sizeCoefficient', 'nominalSizeInches', 'coneAngle', 'opening', 'rangeability', 'connectionDn']);
}

export function isLossElement(value: unknown): value is import('./model').LossElement {
  return record(value) && isFitting(value);
}

function pipes(value: unknown) {
  return entries(value, (item) => named(item) && typeof item.enabled === 'boolean'
    && [item.startNode, item.endNode, item.material].every((field) => typeof field === 'string')
    && choice(item.side, ['suction', 'discharge', 'intermediate']) && choice(item.frictionMode, ['auto', 'manual'])
    && (item.frictionCorrelation === undefined || choice(item.frictionCorrelation, ['colebrook', 'churchill', 'haaland', 'swamee-jain']))
    && strings(item, ['roughnessId', 'materialId'])
    && (item.dimension === undefined || (record(item.dimension) && optionalChoice(item.dimension.mode, ['direct']) && strings(item.dimension, ['recordId'])
      && numbers(item.dimension, ['outerDiameter', 'wall', 'innerDiameter'])))
    && numbers(item, ['length', 'diameter', 'roughness', 'elevationChange', 'startElevation', 'endElevation', 'frictionFactor']) && entries(item.fittings, isFitting));
}

function npsh(value: unknown) {
  if (!record(value) || !optionalChoice(value.method, ['inlet', 'flange']) || !optionalChoice(value.source, ['soll', 'ist', 'bep', 'manual'])
    || !optionalChoice(value.inletKind, ['open-tank', 'closed-tank', 'pipe-section'])
    || !optionalChoice(value.pressureReference, ['absolute', 'gauge']) || !optionalChoice(value.medium, ['water', 'other'])) return false;
  const { overrides } = value;
  return overrides === undefined || (record(overrides) && npshFields.every((key) => overrides[key] === null || numbers(overrides, [key])));
}

function pump(value: unknown) {
  return record(value) && typeof value.id === 'string' && entries(value.curve, (row) => typeof row.id === 'string' && record(row.values)
    && numbers(row.values, ['flow', 'head', 'efficiency', 'required', 'shaft']));
}

function diagram(value: unknown) {
  if (!record(value) || !entries(value.nodes, (node) => named(node) && choice(node.kind, diagramKinds)
    && typeof node.x === 'number' && typeof node.y === 'number' && Number.isFinite(node.x) && Number.isFinite(node.y)
    && (node.boundarySlot === undefined || (choice(node.boundarySlot, ['inlet', 'outlet']) && isBoundaryNode(node.kind as typeof diagramKinds[number])))
    && (node.draftBoundary === undefined || (node.boundarySlot === undefined && boundary(node.draftBoundary)))
    && (node.localPump === undefined || (node.kind === 'pump' && record(node.localPump) && pump(node.localPump.pump) && numbers(node.localPump, ['elevation', 'speed'])))
    && (node.fittingId === undefined || typeof node.fittingId === 'string')
    && (node.draftFitting === undefined || (node.fittingId === undefined && isLossElement(node.draftFitting))))) return false;
  return value.bypassIds === undefined || (Array.isArray(value.bypassIds) && value.bypassIds.every((id) => typeof id === 'string'));
}

export function parseHydraulicProject(json: string): HydraulicProject | undefined {
  let decoded: unknown;
  try { decoded = JSON.parse(json); } catch { return undefined; }
  if (!record(decoded) || (decoded.version !== undefined && decoded.version !== 1 && decoded.version !== 2)) return;

  const project = decoded.version === undefined ? decoded : decoded.project;
  if (!record(project) || typeof project.name !== 'string' || !choice(project.layout, ['open-path', 'closed-loop'])
    || !choice(project.target, ['head', 'outlet-pressure', 'inlet-pressure', 'loss'])
    || (project.vesselMode !== undefined && !choice(project.vesselMode, ['open-tanks', 'closed-tanks']))
    || (project.loopReference !== undefined && typeof project.loopReference !== 'boolean')
    || (project.loopBoundary !== undefined && !boundary(project.loopBoundary)) || !boundary(project.inlet) || !boundary(project.outlet)
    || !numbers(project, ['flow', 'pumpElevation', 'npshReferenceOffset', 'specifiedHead']) || !pipes(project.pipes)
    || (project.elevation !== undefined && (!record(project.elevation) || !choice(project.elevation.mode, ['automatic', 'manual'])
      || !numbers(project.elevation, ['manualHead', 'inletOffset', 'pumpOffset', 'outletOffset'])))
    || (project.npsh !== undefined && !npsh(project.npsh))
    || (project.diagram !== undefined && !diagram(project.diagram))) return;

  const { fluid, resistance, pumpSetup, parallelSetup } = project;
  if (!record(fluid) || typeof fluid.name !== 'string' || !choice(fluid.viscosityKind, ['dynamic', 'kinematic'])
    || !numbers(fluid, ['temperature', 'density', 'viscosity', 'vaporPressure', 'atmosphericPressure', 'solidsFraction', 'solidsDensity', 'heatCapacity'])
    || !record(resistance) || !choice(resistance.mode, ['sections', 'quadratic', 'table'])
    || !numbers(resistance, ['coefficient', 'suctionPercent'])
    || (resistance.suctionPercentEnabled !== undefined && typeof resistance.suctionPercentEnabled !== 'boolean')
    || !entries(resistance.points, (point) => (point.id === undefined || typeof point.id === 'string') && numbers(point, ['flow', 'head']))) return;

  if (pumpSetup !== undefined && (!record(pumpSetup) || !pump(pumpSetup.primary)
    || (pumpSetup.secondary !== undefined && !pump(pumpSetup.secondary))
    || (pumpSetup.connection !== undefined && !choice(pumpSetup.connection, ['series', 'parallel']))
    || (pumpSetup.useCombined !== undefined && typeof pumpSetup.useCombined !== 'boolean')
    || (pumpSetup.speeds !== undefined && (!record(pumpSetup.speeds) || !numbers(pumpSetup.speeds, ['reference', 'adjusted']))))) return;

  if (parallelSetup !== undefined && (!record(parallelSetup) || typeof parallelSetup.separate !== 'boolean'
    || !choice(parallelSetup.driver, ['flow', 'head']) || !numbers(parallelSetup, ['head', 'maximum'])
    || !entries(parallelSetup.branches, (branch) => named(branch) && pipes(branch.pipes)
      && (branch.outlet === undefined || boundary(branch.outlet))))) return;

  const validated = project as unknown as HydraulicProject;
  const allPipes = [...validated.pipes, ...(validated.parallelSetup?.branches.flatMap((branch) => branch.pipes) ?? [])];
  const ids = [
    ...allPipes.flatMap((pipe) => [pipe.id, ...pipe.fittings.map(({ id }) => id)]),
    ...(validated.diagram?.nodes.flatMap((node) => [node.id, ...(node.draftFitting ? [node.draftFitting.id] : []),
      ...(node.localPump ? [node.localPump.pump.id, ...node.localPump.pump.curve.map(({ id }) => id)] : [])]) ?? []),
    ...(validated.parallelSetup?.branches.map(({ id }) => id) ?? []),
    ...[validated.pumpSetup?.primary, validated.pumpSetup?.secondary].flatMap((item) => item ? [item.id, ...item.curve.map(({ id }) => id)] : []),
  ];
  if (new Set(ids).size !== ids.length) return;
  const attachedIds = validated.diagram?.nodes.flatMap(({ fittingId }) => fittingId ? [fittingId] : []) ?? [];
  if (new Set(attachedIds).size !== attachedIds.length) return;
  return validated;
}

export function serializeHydraulicProject(project: HydraulicProject) {
  return JSON.stringify({ version: 2, project }, finiteJson, 2);
}

export function finiteJson(_key: string, value: unknown) {
  return typeof value === 'number' && !Number.isFinite(value) ? undefined : value;
}

export function readHydraulicProject(): HydraulicProject | undefined {
  try {
    const saved = globalThis.localStorage?.getItem(key);
    return saved ? parseHydraulicProject(saved) : undefined;
  } catch {
    return undefined;
  }
}

export function writeHydraulicProject(project: HydraulicProject) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify({ version: project.diagram ? 2 : 1, project }, finiteJson));
  } catch {
    // The current in-memory project remains usable if local storage is unavailable.
  }
}
