import { Button } from '../../components/Button';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { InputField, InputSection, SelectField } from '../../components/FormFields';
import { automaticElevationDefaults, resolveGeodeticElevation } from '../../hydraulics/elevation';
import { absolutePressure, pressureFromAbsolute, resolveViscosity } from './hydraulics';
import { changeInstallationMode, installationMode, targetIsAvailable } from './installationMode';
import { InstallationTabs } from './InstallationTabs';
import { InstallationContextSketch } from './InstallationVisuals';
import type { HydraulicProject } from './model';
import { PumpFormulas, PumpValues } from './PumpCalculationParts';
import { PumpFieldRow } from './PumpFieldRow';
import { QuantityField } from './QuantityField';
import { mediaLibrary } from './referenceData';
import { mixture } from './specialHydraulics';
import { formatNumber, units } from './units';
import { useValidationFields } from './validationFields';
import { waterPropertiesAt } from './waterSaturation';

type Fluid = HydraulicProject['fluid'];
type Boundary = HydraulicProject['inlet'];
type Elevation = NonNullable<HydraulicProject['elevation']>;

interface ProjectInputsProps {
  project: HydraulicProject;
  onChange: (project: HydraulicProject) => void;
}

function FluidInputs({ fluid, onChange }: { fluid: Fluid; onChange: (fluid: Fluid) => void }) {
  return <InputSection title="Fördermedium">
    <PumpFieldRow fields={['fluid.density', 'fluid.viscosity']}>
      <QuantityField label="Dichte ρ" field="fluid.density" value={fluid.density} units={units.density}
        onValue={(density) => onChange({ ...fluid, density })} />
      <QuantityField key={fluid.viscosityKind} field="fluid.viscosity"
        label={fluid.viscosityKind === 'dynamic' ? 'Dynamische Viskosität μ' : 'Kinematische Viskosität ν'}
        value={fluid.viscosity} units={fluid.viscosityKind === 'dynamic' ? units.dynamicViscosity : units.kinematicViscosity}
        onValue={(viscosity) => onChange({ ...fluid, viscosity })} />
    </PumpFieldRow>
  </InputSection>;
}

function FluidOptions({ fluid, showAtmosphere, onChange }: { fluid: Fluid; showAtmosphere: boolean; onChange: (fluid: Fluid) => void }) {
  const validation = useValidationFields();
  const viscosities = resolveViscosity(fluid);
  const viscosityModeLocked = fluid.viscosity !== undefined && viscosities === undefined;
  const solids = mixture(fluid.density, fluid.solidsDensity, fluid.solidsFraction);
  const water = fluid.temperature === undefined ? undefined : waterPropertiesAt(fluid.temperature);

  return (
    <>
      <details className="pump-disclosure pipe-wide" open={validation.has('fluid.vaporPressure') || validation.has('fluid.atmosphericPressure') || undefined}>
        <summary>Ergänzungen zum Fördermedium</summary>
        <div className="pump-compact-fields">
          <SelectField
            label="Viskosität eingeben als"
            value={fluid.viscosityKind}
            disabled={viscosityModeLocked}
            description={viscosityModeLocked ? 'Für die Umrechnung sind eine gültige Dichte und Viskosität erforderlich.' : undefined}
            onChange={(event) => {
              const viscosityKind = event.currentTarget.value as Fluid['viscosityKind'];
              onChange({ ...fluid, viscosityKind, viscosity: viscosities?.[viscosityKind] });
            }}
          >
            <option value="dynamic">Dynamische Viskosität μ</option>
            <option value="kinematic">Kinematische Viskosität ν</option>
          </SelectField>
          <InputField label="Bezeichnung des Fördermediums" value={fluid.name} onChange={(event) => onChange({ ...fluid, name: event.currentTarget.value })} />
          {showAtmosphere && <QuantityField label="Atmosphärendruck (absolut)" field="fluid.atmosphericPressure" value={fluid.atmosphericPressure} units={absolutePressureUnits} onValue={(atmosphericPressure) => onChange({ ...fluid, atmosphericPressure })} />}
          <QuantityField label="Temperatur" description="Eine Änderung berechnet die übrigen Stoffwerte nicht neu." value={fluid.temperature} units={units.temperature} onValue={(temperature) => onChange({ ...fluid, temperature })} />
          <QuantityField label="Dampfdruck pᵥ (absolut)" field="fluid.vaporPressure" value={fluid.vaporPressure} units={absolutePressureUnits} onValue={(vaporPressure) => onChange({ ...fluid, vaporPressure })} />
          <QuantityField label="Spezifische Wärmekapazität" value={fluid.heatCapacity} units={units.heatCapacity} onValue={(heatCapacity) => onChange({ ...fluid, heatCapacity })} />
        </div>
        <div className="pump-actions">
          <Button variant="secondary" disabled={!water} onClick={() => {
            if (!water) return;
            onChange({ ...fluid, name: 'Wasser', density: water.density, vaporPressure: water.vapourPressure,
              viscosity: fluid.viscosityKind === 'kinematic' ? water.kinematicViscosity : water.kinematicViscosity * water.density });
          }}>KSB-Stoffwerte für Wasser bei dieser Temperatur übernehmen</Button>
          {mediaLibrary.map((medium) => (
            <Button key={medium.name} variant="secondary" onClick={() => onChange({ ...fluid, ...medium })}>Richtwerte für {medium.name} übernehmen</Button>
          ))}
        </div>
      </details>
      <details className="pump-disclosure pipe-wide" open={validation.has('fluid.solidsFraction') || undefined}>
        <summary>Fördermedium mit Feststoffgehalt</summary>
        <CalculationTemplate inputTitle={false} resultsBelowInputs inputs={<>
          <p className="field-description">Flüssigkeitsdichte aus dem Fördermedium{fluid.density === undefined ? ' ergänzen.' : ' · ' + formatNumber(fluid.density) + ' kg/m³.'}</p>
          <QuantityField label="Feststoffkonzentration" field="fluid.solidsFraction" value={fluid.solidsFraction} units={units.percent} onValue={(solidsFraction) => onChange({ ...fluid, solidsFraction })} />
          <QuantityField label="Feststoffdichte" value={fluid.solidsDensity} units={units.density} onValue={(solidsDensity) => onChange({ ...fluid, solidsDensity })} />
        </>} formulas={<PumpFormulas ids={['solids']} />}
          status={!solids && fluid.solidsDensity !== undefined && fluid.solidsFraction !== undefined && <CalculationStatus state="invalid">Prüfe Dichte, Feststoffdichte und Konzentration.</CalculationStatus>}
          results={solids && <><PumpValues values={[
            ['Mischungsdichte', solids.density, 'kg/m³', true], ['Massenanteil Feststoff', solids.massFraction * 100, '%'],
          ]} /><p className="field-description">Die Anlagenberechnung verwendet die oben eingegebene Dichte.</p></>} />
      </details>
    </>
  );
}

const absolutePressureUnits = units.pressure.map((unit) => unit.label === 'bar' ? { ...unit, label: 'bara' } : unit);
const gaugePressureUnits = units.pressure.map((unit) => unit.label === 'bar' ? { ...unit, label: 'barg' } : unit);

interface BoundaryInputsProps {
  boundary: Boundary;
  position: 'inlet' | 'outlet' | 'loop';
  atmosphericPressure: number | undefined;
  solvesPressure: boolean;
  showElevation?: boolean;
  onChange: (boundary: Boundary) => void;
}

function useBoundaryFields({ boundary, position, atmosphericPressure, solvesPressure, showElevation = true, onChange }: BoundaryInputsProps, compact = false) {
  const validation = useValidationFields();
  const inlet = position !== 'outlet';
  const loop = position === 'loop';
  const title = loop ? 'Gemeinsamer Bilanzpunkt' : inlet ? 'Eintritt e' : 'Austritt a';
  const description = loop ? 'Verwende einen Messpunkt vor der Pumpe mit bekanntem Druck. Dieser Punkt dient als Bezug für die optionalen Druck- und NPSH-Berechnungen.'
    : inlet ? 'Bilanzgrenze vor der Anlage.'
      : 'Die Bilanzgrenze bestimmt die Geschwindigkeitshöhe und die Behandlung des Austrittsverlusts.';
  const atmosphericBoundary = boundary.kind === 'open-tank' || boundary.kind === 'free-jet';
  const canConvertBasis = atmosphericPressure !== undefined && Number.isFinite(atmosphericPressure) && atmosphericPressure > 0;
  const needsArea = boundary.kind === 'pipe-section' || boundary.kind === 'free-jet';

  function changePressureBasis(pressureReference: Boundary['pressureReference']) {
    if (pressureReference === boundary.pressureReference) return;
    if (boundary.pressure === undefined) {
      onChange({ ...boundary, pressureReference });
    } else if (canConvertBasis) {
      const currentAbsolute = absolutePressure(boundary.pressure, boundary.pressureReference, atmosphericPressure);
      const pressure = pressureFromAbsolute(currentAbsolute, pressureReference, atmosphericPressure);
      onChange({ ...boundary, pressureReference, pressure });
    }
  }

  const boundaryType = <SelectField label={`Bilanzgrenze ${title}`} error={validation.error(`${position}.kind`)} value={boundary.kind} onChange={(event) => onChange({ ...boundary, kind: event.currentTarget.value as Boundary['kind'] })}>
        {!loop && <option value="open-tank">Offener grosser Behälter</option>}
        <option value="closed-tank">Geschlossener Behälter mit vorgegebenem Druck</option>
        <option value="pipe-section">Rohrquerschnitt</option>
        {!inlet && <option value="free-jet">Freier Rohrstrahl</option>}
      </SelectField>;
  const pressureBasis = !atmosphericBoundary && <SelectField
    label={`Druckbezug ${title}`} value={boundary.pressureReference}
    disabled={boundary.pressure !== undefined && !canConvertBasis}
    description={!canConvertBasis ? 'Für die Umrechnung zwischen Druckbezügen wird der Atmosphärendruck benötigt.' : undefined}
    onChange={(event) => changePressureBasis(event.currentTarget.value as Boundary['pressureReference'])}
  >
    <option value="absolute">Absolutdruck</option>
    <option value="gauge">Relativdruck</option>
  </SelectField>;

  const elevation = showElevation && <QuantityField label={`Geodätische Höhe ${inlet ? 'zₑ' : 'zₐ'}`} field={`${position}.elevation`}
    description={!compact && boundary.kind.endsWith('tank') ? 'Höhe des Flüssigkeitsspiegels über dem gewählten Nullniveau.' : undefined}
    value={boundary.elevation} units={units.length} onValue={(elevation) => onChange({ ...boundary, elevation })} />;
  const area = needsArea && <QuantityField label={`Strömungsquerschnitt ${inlet ? 'Aₑ' : 'Aₐ'}`} field={`${position}.area`}
    value={boundary.area} units={units.area} onValue={(area) => onChange({ ...boundary, area })} />;
  const pressure = !atmosphericBoundary && (solvesPressure
    ? <p className="field-description">{title} · Der Druck wird berechnet.</p>
    : <QuantityField label={`Statischer Druck ${inlet ? 'pₑ' : 'pₐ'}`} field={`${position}.pressure`}
        value={boundary.pressure} units={boundary.pressureReference === 'absolute' ? absolutePressureUnits : gaugePressureUnits}
        onValue={(pressure) => onChange({ ...boundary, pressure })} />);
  return { title, description, boundaryType, pressureBasis, elevation, area, pressure, atmosphericBoundary };
}

export function BoundaryInputs(props: BoundaryInputsProps) {
  const fields = useBoundaryFields(props);
  return <InputSection title={fields.title} description={fields.description}>
    {fields.boundaryType}
    <PumpFieldRow fields={[`${props.position}.elevation`, `${props.position}.area`]}>{fields.elevation}{fields.area}</PumpFieldRow>
    {fields.atmosphericBoundary ? <p className="field-description">Der statische Druck an dieser Grenze entspricht dem Atmosphärendruck.</p> : (
      <PumpFieldRow fields={[`${props.position}.pressure`]}>{fields.pressureBasis}{fields.pressure}</PumpFieldRow>
    )}
  </InputSection>;
}

function BoundaryPair({ inlet, outlet }: { inlet: BoundaryInputsProps; outlet: BoundaryInputsProps }) {
  const validation = useValidationFields();
  const entry = useBoundaryFields(inlet, true);
  const exit = useBoundaryFields(outlet, true);
  return <InputSection title="Eintritt e und Austritt a">
    {(entry.elevation || exit.elevation) && <PumpFieldRow fields={['inlet.elevation', 'outlet.elevation']}>{entry.elevation}{exit.elevation}</PumpFieldRow>}
    {(entry.area || exit.area) && <PumpFieldRow fields={['inlet.area', 'outlet.area']}>{entry.area}{exit.area}</PumpFieldRow>}
    {(entry.pressure || exit.pressure) && <PumpFieldRow fields={['inlet.pressure', 'outlet.pressure']}>{entry.pressure}{exit.pressure}</PumpFieldRow>}
    <div className="pump-compact-fields pipe-wide">
      <details className="pump-disclosure" open={validation.has('inlet.kind') || undefined}>
        <summary>Ergänzungen zum Eintritt</summary>
        <div className="pump-stack">{entry.boundaryType}{entry.pressureBasis}</div>
      </details>
      <details className="pump-disclosure" open={validation.has('outlet.kind') || undefined}>
        <summary>Ergänzungen zum Austritt</summary>
        <div className="pump-stack">{exit.boundaryType}{exit.pressureBasis}</div>
      </details>
    </div>
  </InputSection>;
}

export function ProjectInputs({ project, onChange }: ProjectInputsProps) {
  const validation = useValidationFields();
  const closedLoop = project.layout === 'closed-loop';
  const needsReference = !closedLoop || project.loopReference === true;
  const mode = installationMode(project);
  const heights = resolveGeodeticElevation(project);
  const elevation = project.elevation;
  const hasNetworkModel = project.resistance.mode === 'sections';

  function changeElevation(changes: Partial<Elevation>) {
    onChange({ ...project, elevation: { ...automaticElevationDefaults, ...(elevation ?? { manualHead: heights.head }), ...changes } });
  }

  function setBoundary(position: 'inlet' | 'outlet', boundary: Boundary) {
    const updated = { ...project, [position]: boundary };
    onChange(targetIsAvailable(updated, project.target) ? updated : { ...updated, target: 'head' });
  }

  const fields = <CalculationTemplate inputTitle={false}
    visual={<figure className="pump-installation-visual"><InstallationContextSketch project={project} /></figure>}
    inputs={<div className="pump-stack">
      <QuantityField label="Volumenstrom Q" field="flow" value={project.flow} units={units.flow} onValue={(flow) => onChange({ ...project, flow })} />
      <FluidInputs fluid={project.fluid} onChange={(fluid) => onChange({ ...project, fluid })} />
      {(!closedLoop || project.resistance.mode === 'sections') && <InputSection title="Geodätische Förderhöhe">
        <SelectField label="Höhenmodell" value={heights.automatic ? 'automatic' : 'manual'}
          onChange={(event) => {
            const selected = event.currentTarget.value;
            if (selected === 'automatic') changeElevation({ mode: selected });
            if (selected === 'manual') changeElevation({ mode: selected, manualHead: elevation?.manualHead ?? heights.head });
          }}>
          {hasNetworkModel && <option value="automatic">Automatisch aus Rohrleitungsabschnitten</option>}
          <option value="manual">{closedLoop ? 'Bilanz am gemeinsamen Kreislaufpunkt' : 'Manuelle geodätische Förderhöhe'}</option>
        </SelectField>
        {!closedLoop && !heights.automatic && <QuantityField label="Geodätische Förderhöhe Hgeo" field="elevation.manualHead"
          value={elevation?.mode === 'manual' ? elevation.manualHead : heights.head} units={units.length} onValue={(manualHead) => changeElevation({ mode: 'manual', manualHead })} />}
        {heights.automatic && <p className="pump-linked-value"><span aria-hidden="true">↗</span> H<sub>geo</sub> {' = '}
          {heights.head === undefined || heights.issues.some(({ severity }) => severity === 'error' || severity === 'missing') ? 'offen' : `${formatNumber(heights.head)} m`}</p>}
      </InputSection>}
      {!closedLoop && <BoundaryPair inlet={{ boundary: project.inlet, position: 'inlet', atmosphericPressure: project.fluid.atmosphericPressure,
        solvesPressure: project.target === 'inlet-pressure', onChange: (inlet) => setBoundary('inlet', inlet) }}
        outlet={{ boundary: project.outlet, position: 'outlet', atmosphericPressure: project.fluid.atmosphericPressure,
          showElevation: !heights.automatic && elevation?.mode !== 'manual',
          solvesPressure: project.target === 'outlet-pressure', onChange: (outlet) => setBoundary('outlet', outlet) }} />}
    </div>}
    formulas={<div className="pump-stack">
      <PumpFormulas ids={['viscosity', 'energy']} title="Formeln & Beschreibung" />
      <FluidOptions fluid={project.fluid} showAtmosphere={needsReference} onChange={(fluid) => onChange({ ...project, fluid })} />
      <details className="pump-disclosure" open={validation.has('loop.') || validation.has('elevation.pumpOffset') || validation.has('elevation.inletOffset') || validation.has('elevation.outletOffset') || undefined}>
        <summary>Ergänzungen zur Pumpenaufstellung</summary>
        <div className="pump-stack">
          <QuantityField label="Höhe der Saugflanschmitte zₛ" description="Bezieht sich auf dasselbe Nullniveau wie die Eintrittshöhe." field="pumpElevation"
            value={project.pumpElevation} units={units.length} onValue={(pumpElevation) => onChange({ ...project, pumpElevation })} />
          {heights.automatic && heights.suctionFlangeElevation !== undefined && <p className="pump-linked-value">
            <span aria-hidden="true">↗</span> Wirksame Saugflanschhöhe {formatNumber(heights.suctionFlangeElevation)} m</p>}
          {heights.automatic && <>
            <p className="field-description">Versätze in Strömungsrichtung eingeben. Wenn die Höhenänderung bereits in einem Rohrabschnitt enthalten ist, beträgt der Versatz 0 m.</p>
            {!closedLoop && <QuantityField label="Vom Eintrittsbezugspunkt zum Rohranfang" field="elevation.inletOffset" units={units.length} value={elevation?.inletOffset} onValue={(inletOffset) => changeElevation({ inletOffset })} />}
            <QuantityField label="Vom Saug- zum Druckstutzen" field="elevation.pumpOffset" units={units.length} value={elevation?.pumpOffset} onValue={(pumpOffset) => changeElevation({ pumpOffset })} />
            {!closedLoop && <QuantityField label="Vom Rohrende zum Austrittsbezugspunkt" field="elevation.outletOffset" units={units.length} value={elevation?.outletOffset} onValue={(outletOffset) => changeElevation({ outletOffset })} />}
          </>}
          <QuantityField label="NPSH-Bezugsebene Δzref" description="Höhe der Saugflanschmitte minus Höhe der NPSH-Bezugsebene. Bei gleicher Bezugsebene 0 m." value={project.npshReferenceOffset} units={units.length} onValue={(npshReferenceOffset) => onChange({ ...project, npshReferenceOffset })} />
          {closedLoop && <>
            <InputField label="Saugseitigen Bezugspunkt im Kreislauf angeben" type="checkbox" checked={needsReference} onChange={(event) => onChange({ ...project, loopReference: event.currentTarget.checked })} />
            {needsReference && <BoundaryInputs boundary={project.loopBoundary ?? { kind: 'pipe-section', pressureReference: 'absolute' }} position="loop" atmosphericPressure={project.fluid.atmosphericPressure} solvesPressure={false} onChange={(loopBoundary) => onChange({ ...project, loopBoundary })} />}
          </>}
          <div><Button variant="secondary" onClick={() => onChange({ ...project, pumpElevation: undefined, npshReferenceOffset: undefined, loopReference: false, loopBoundary: undefined })}>Pumpenaufstellung zurücksetzen</Button></div>
        </div>
      </details>
    </div>} />;

  return (
    <details className="pump-disclosure pump-project-inputs" open>
      <summary>Gegebene Eingabeparameter</summary>
      <div className="pump-stack">
      {project.diagram ? fields : <InstallationTabs value={mode} onChange={(selected) => {
        if (selected !== mode) onChange(changeInstallationMode(project, selected));
      }}>{fields}</InstallationTabs>}
      </div>
    </details>
  );
}
