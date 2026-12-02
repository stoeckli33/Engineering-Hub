import { Button } from '../../components/Button';
import { InputField, InputSection, SelectField } from '../../components/FormFields';
import { absolutePressure, pressureFromAbsolute, resolveViscosity } from './hydraulics';
import type { HydraulicProject } from './model';
import { QuantityField } from './QuantityField';
import { mediaLibrary } from './referenceData';
import { formatNumber, units } from './units';

type Fluid = HydraulicProject['fluid'];
type Boundary = HydraulicProject['inlet'];

interface ProjectInputsProps {
  project: HydraulicProject;
  onChange: (project: HydraulicProject) => void;
}

function FluidInputs({ fluid, onChange }: { fluid: Fluid; onChange: (fluid: Fluid) => void }) {
  const viscosities = resolveViscosity(fluid);
  const viscosityModeLocked = fluid.viscosity !== undefined && viscosities === undefined;

  return (
    <div className="pump-stack">
      <InputSection title="Fördermedium" description="Die Stoffwerte sind frei einstellbar. Eine Änderung der Temperatur berechnet die übrigen Stoffwerte nicht neu.">
        <InputField label="Bezeichnung des Fördermediums" value={fluid.name} onChange={(event) => onChange({ ...fluid, name: event.currentTarget.value })} />
        <QuantityField label="Temperatur" value={fluid.temperature} units={units.temperature} onValue={(temperature) => onChange({ ...fluid, temperature })} />
        <QuantityField label="Dichte ρ" value={fluid.density} units={units.density} onValue={(density) => onChange({ ...fluid, density })} />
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
        <QuantityField
          key={fluid.viscosityKind}
          label={fluid.viscosityKind === 'dynamic' ? 'Dynamische Viskosität μ' : 'Kinematische Viskosität ν'}
          value={fluid.viscosity}
          units={fluid.viscosityKind === 'dynamic' ? units.dynamicViscosity : units.kinematicViscosity}
          onValue={(viscosity) => onChange({ ...fluid, viscosity })}
        />
        <QuantityField label="Atmosphärendruck (absolut)" value={fluid.atmosphericPressure} units={absolutePressureUnits} onValue={(atmosphericPressure) => onChange({ ...fluid, atmosphericPressure })} />
        <QuantityField label="Dampfdruck p_d (absolut)" value={fluid.vaporPressure} units={absolutePressureUnits} onValue={(vaporPressure) => onChange({ ...fluid, vaporPressure })} />
      </InputSection>
      {viscosities && (
        <p>μ = {formatNumber(viscosities.dynamic)} Pa·s · ν = {formatNumber(viscosities.kinematic * 1e6)} mm²/s</p>
      )}
      <div className="pump-actions">
        {mediaLibrary.map((medium) => (
          <Button key={medium.name} variant="secondary" onClick={() => onChange({ ...fluid, ...medium })}>Richtwerte für {medium.name} übernehmen</Button>
        ))}
      </div>
      <details className="pump-disclosure">
        <summary>Optionale Stoffwerte</summary>
        <InputSection title="Stoffwerte für weiterführende Berechnungen" description="Diese Werte werden im Projekt gespeichert. Die Anlagenberechnung verwendet derzeit die Stoffwerte eines homogenen Newtonschen Mediums.">
          <QuantityField label="Feststoffkonzentration" value={fluid.solidsFraction} units={units.percent} onValue={(solidsFraction) => onChange({ ...fluid, solidsFraction })} />
          <QuantityField label="Feststoffdichte" value={fluid.solidsDensity} units={units.density} onValue={(solidsDensity) => onChange({ ...fluid, solidsDensity })} />
          <QuantityField label="Spezifische Wärmekapazität" value={fluid.heatCapacity} units={units.heatCapacity} onValue={(heatCapacity) => onChange({ ...fluid, heatCapacity })} />
        </InputSection>
      </details>
    </div>
  );
}

const absolutePressureUnits = units.pressure.map((unit) => unit.label === 'bar' ? { ...unit, label: 'bara' } : unit);
const gaugePressureUnits = units.pressure.map((unit) => unit.label === 'bar' ? { ...unit, label: 'barg' } : unit);

interface BoundaryInputsProps {
  boundary: Boundary;
  position: 'inlet' | 'outlet' | 'loop';
  atmosphericPressure: number | undefined;
  solvesPressure: boolean;
  onChange: (boundary: Boundary) => void;
}

function BoundaryInputs({ boundary, position, atmosphericPressure, solvesPressure, onChange }: BoundaryInputsProps) {
  const inlet = position !== 'outlet';
  const loop = position === 'loop';
  const title = loop ? 'Gemeinsamer Bilanzpunkt' : inlet ? 'Eintritt e' : 'Austritt a';
  const description = loop ? 'Der Kreislauf beginnt und endet am selben Druck- und Höhenbezug.'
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

  return (
    <InputSection title={title} description={description}>
      <SelectField label={`Bilanzgrenze ${title}`} value={boundary.kind} onChange={(event) => onChange({ ...boundary, kind: event.currentTarget.value as Boundary['kind'] })}>
        <option value="open-tank">Offener grosser Behälter</option>
        <option value="closed-tank">Geschlossener grosser Behälter</option>
        <option value="pipe-section">Rohrquerschnitt</option>
        {!inlet && <option value="free-jet">Freier Rohrstrahl</option>}
      </SelectField>
      <QuantityField label={`Geodätische Höhe ${inlet ? 'zₑ' : 'zₐ'}`} value={boundary.elevation} units={units.length} onValue={(elevation) => onChange({ ...boundary, elevation })} />
      {needsArea && <QuantityField label={`Strömungsquerschnitt ${inlet ? 'Aₑ' : 'Aₐ'}`} value={boundary.area} units={units.area} onValue={(area) => onChange({ ...boundary, area })} />}
      {atmosphericBoundary ? (
        <p>Der statische Druck an dieser Grenze entspricht dem Atmosphärendruck.</p>
      ) : (
        <>
          <SelectField
            label={`Druckbezug ${title}`}
            value={boundary.pressureReference}
            disabled={boundary.pressure !== undefined && !canConvertBasis}
            description={!canConvertBasis ? 'Für die Umrechnung zwischen Druckbezügen wird der Atmosphärendruck benötigt.' : undefined}
            onChange={(event) => changePressureBasis(event.currentTarget.value as Boundary['pressureReference'])}
          >
            <option value="absolute">Absolutdruck</option>
            <option value="gauge">Relativdruck</option>
          </SelectField>
          {solvesPressure ? <p>Der Druck an dieser Grenze wird berechnet.</p> : (
            <QuantityField
              label={`Statischer Druck ${inlet ? 'pₑ' : 'pₐ'}`}
              value={boundary.pressure}
              units={boundary.pressureReference === 'absolute' ? absolutePressureUnits : gaugePressureUnits}
              onValue={(pressure) => onChange({ ...boundary, pressure })}
            />
          )}
        </>
      )}
    </InputSection>
  );
}

export function ProjectInputs({ project, onChange }: ProjectInputsProps) {
  return (
    <div className="pump-stack">
      <InputSection title="Projekt und Förderstrom">
        <InputField label="Projektname" value={project.name} onChange={(event) => onChange({ ...project, name: event.currentTarget.value })} />
        <QuantityField label="Volumenstrom Q" value={project.flow} units={units.flow} onValue={(flow) => onChange({ ...project, flow })} />
        <SelectField label="Anlagenart" value={project.layout} onChange={(event) => onChange({ ...project, layout: event.currentTarget.value as HydraulicProject['layout'] })}>
          <option value="open-path">Strömungsweg mit Eintritt und Austritt</option>
          <option value="closed-loop">Geschlossener Kreislauf</option>
        </SelectField>
        <QuantityField label="Pumpenaufstellhöhe zₚ (optional)" description="Für die spätere NPSH-Berechnung vorgesehen." value={project.pumpElevation} units={units.length} onValue={(pumpElevation) => onChange({ ...project, pumpElevation })} />
      </InputSection>
      <FluidInputs fluid={project.fluid} onChange={(fluid) => onChange({ ...project, fluid })} />
      <BoundaryInputs boundary={project.inlet} position={project.layout === 'closed-loop' ? 'loop' : 'inlet'} atmosphericPressure={project.fluid.atmosphericPressure} solvesPressure={project.layout === 'open-path' && project.target === 'inlet-pressure'} onChange={(inlet) => onChange({ ...project, inlet })} />
      {project.layout === 'open-path' && <BoundaryInputs boundary={project.outlet} position="outlet" atmosphericPressure={project.fluid.atmosphericPressure} solvesPressure={project.target === 'outlet-pressure'} onChange={(outlet) => onChange({ ...project, outlet })} />}
    </div>
  );
}
