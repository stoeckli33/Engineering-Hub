import { Button } from '../../components/Button';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { InputField, InputSection, SelectField } from '../../components/FormFields';
import { absolutePressure, pressureFromAbsolute, resolveViscosity } from './hydraulics';
import type { HydraulicProject } from './model';
import { PumpFormulas, PumpValues } from './PumpCalculationParts';
import { QuantityField } from './QuantityField';
import { mediaLibrary } from './referenceData';
import { mixture } from './specialHydraulics';
import { formatNumber, units } from './units';
import { useValidationFields } from './validationFields';

type Fluid = HydraulicProject['fluid'];
type Boundary = HydraulicProject['inlet'];

interface ProjectInputsProps {
  project: HydraulicProject;
  onChange: (project: HydraulicProject) => void;
}

function FluidInputs({ fluid, showAtmosphere, onChange }: { fluid: Fluid; showAtmosphere: boolean; onChange: (fluid: Fluid) => void }) {
  const validation = useValidationFields();
  const viscosities = resolveViscosity(fluid);
  const viscosityModeLocked = fluid.viscosity !== undefined && viscosities === undefined;
  const solids = mixture(fluid.density, fluid.solidsDensity, fluid.solidsFraction);

  return (
    <div className="pump-stack">
      <CalculationTemplate inputTitle={false} inputs={<>
        <InputSection title="Fördermedium" description="Die Stoffwerte sind frei einstellbar. Eine Änderung der Temperatur berechnet die übrigen Stoffwerte nicht neu.">
          <InputField label="Bezeichnung des Fördermediums" value={fluid.name} onChange={(event) => onChange({ ...fluid, name: event.currentTarget.value })} />
          <QuantityField label="Dichte ρ" field="fluid.density" value={fluid.density} units={units.density} onValue={(density) => onChange({ ...fluid, density })} />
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
            field="fluid.viscosity"
            label={fluid.viscosityKind === 'dynamic' ? 'Dynamische Viskosität μ' : 'Kinematische Viskosität ν'}
            value={fluid.viscosity}
            units={fluid.viscosityKind === 'dynamic' ? units.dynamicViscosity : units.kinematicViscosity}
            onValue={(viscosity) => onChange({ ...fluid, viscosity })}
          />
          {showAtmosphere && <QuantityField label="Atmosphärendruck (absolut)" field="fluid.atmosphericPressure" value={fluid.atmosphericPressure} units={absolutePressureUnits} onValue={(atmosphericPressure) => onChange({ ...fluid, atmosphericPressure })} />}
        </InputSection>
        <div className="pump-actions">
          {mediaLibrary.map((medium) => (
            <Button key={medium.name} variant="secondary" onClick={() => onChange({ ...fluid, ...medium })}>Richtwerte für {medium.name} übernehmen</Button>
          ))}
        </div>
      </>} formulas={<PumpFormulas ids={['viscosity']} />} />
      <details className="pump-disclosure" open={validation.has('fluid.vaporPressure') || undefined}>
        <summary>Temperatur und Dampfdruck</summary>
        <div className="pump-compact-fields">
          <QuantityField label="Temperatur" value={fluid.temperature} units={units.temperature} onValue={(temperature) => onChange({ ...fluid, temperature })} />
          <QuantityField label="Dampfdruck pᵥ (absolut)" field="fluid.vaporPressure" value={fluid.vaporPressure} units={absolutePressureUnits} onValue={(vaporPressure) => onChange({ ...fluid, vaporPressure })} />
          <QuantityField label="Spezifische Wärmekapazität" value={fluid.heatCapacity} units={units.heatCapacity} onValue={(heatCapacity) => onChange({ ...fluid, heatCapacity })} />
        </div>
      </details>
      <details className="pump-disclosure" open={validation.has('fluid.solidsFraction') || undefined}>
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

export function BoundaryInputs({ boundary, position, atmosphericPressure, solvesPressure, onChange }: BoundaryInputsProps) {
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

  return (
    <InputSection title={title} description={description}>
      <SelectField label={`Bilanzgrenze ${title}`} error={validation.error(`${position}.kind`)} value={boundary.kind} onChange={(event) => onChange({ ...boundary, kind: event.currentTarget.value as Boundary['kind'] })}>
        {!loop && <option value="open-tank">Offener grosser Behälter</option>}
        <option value="closed-tank">Geschlossener Behälter mit vorgegebenem Druck</option>
        <option value="pipe-section">Rohrquerschnitt</option>
        {!inlet && <option value="free-jet">Freier Rohrstrahl</option>}
      </SelectField>
      <QuantityField label={`Geodätische Höhe ${inlet ? 'zₑ' : 'zₐ'}`} field={`${position}.elevation`} description={boundary.kind.endsWith('tank') ? 'Höhe des Flüssigkeitsspiegels über dem gewählten Nullniveau.' : undefined} value={boundary.elevation} units={units.length} onValue={(elevation) => onChange({ ...boundary, elevation })} />
      {needsArea && <QuantityField label={`Strömungsquerschnitt ${inlet ? 'Aₑ' : 'Aₐ'}`} field={`${position}.area`} value={boundary.area} units={units.area} onValue={(area) => onChange({ ...boundary, area })} />}
      {atmosphericBoundary ? (
        <p className="field-description">Der statische Druck an dieser Grenze entspricht dem Atmosphärendruck.</p>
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
          {solvesPressure ? <p className="field-description">Der Druck an dieser Grenze wird berechnet.</p> : (
            <QuantityField
              label={`Statischer Druck ${inlet ? 'pₑ' : 'pₐ'}`}
              field={`${position}.pressure`}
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
  const validation = useValidationFields();
  const closedLoop = project.layout === 'closed-loop';
  const needsReference = !closedLoop || project.loopReference === true;

  return (
    <details className="pump-disclosure" open>
      <summary>Gegebene Eingabeparameter</summary>
      <div className="pump-stack">
      <InputSection title="Förderstrom und Anlagenart">
        <QuantityField label="Volumenstrom Q" field="flow" value={project.flow} units={units.flow} onValue={(flow) => onChange({ ...project, flow })} />
        <SelectField label="Anlagenart" value={project.layout} onChange={(event) => {
          const layout = event.currentTarget.value as HydraulicProject['layout'];
          const target = layout === 'closed-loop' && (project.target === 'inlet-pressure' || project.target === 'outlet-pressure') ? 'head' : project.target;
          onChange({ ...project, layout, target });
        }}>
          <option value="open-path">Strömungsweg mit Eintritt und Austritt</option>
          <option value="closed-loop">Geschlossener Kreislauf</option>
        </SelectField>
      </InputSection>
      <FluidInputs fluid={project.fluid} showAtmosphere={needsReference} onChange={(fluid) => onChange({ ...project, fluid })} />
      {closedLoop ? <p className="field-description">Im geschlossenen Kreislauf heben sich Höhen- und Druckdifferenz der Gesamtbilanz auf. Die Pumpe deckt die Rohr- und Einbauverluste.</p> : <CalculationTemplate inputTitle={false} inputs={<div className="pump-stack">
        <BoundaryInputs boundary={project.inlet} position="inlet" atmosphericPressure={project.fluid.atmosphericPressure} solvesPressure={project.target === 'inlet-pressure'} onChange={(inlet) => onChange({ ...project, inlet })} />
        <BoundaryInputs boundary={project.outlet} position="outlet" atmosphericPressure={project.fluid.atmosphericPressure} solvesPressure={project.target === 'outlet-pressure'} onChange={(outlet) => onChange({ ...project, outlet })} />
      </div>} formulas={<PumpFormulas ids={['pressure']} />} />}
      <details className="pump-disclosure" open={validation.has('loop.') || undefined}><summary>Pumpenaufstellung<span className="field-description pump-summary-description">Die Höhe der Saugflanschmitte dient als Bezug für die NPSH-Berechnung.</span></summary>
        <CalculationTemplate inputTitle={false} inputs={<div className="pump-stack">
          <QuantityField label="Höhe der Saugflanschmitte zₛ" description="Verwende dasselbe Nullniveau wie am Eintritt. Bei einem Flüssigkeitsspiegel auf 0 m ist zₛ oberhalb positiv und unterhalb negativ." value={project.pumpElevation} units={units.length} onValue={(pumpElevation) => onChange({ ...project, pumpElevation })} />
          {closedLoop && <>
            <InputField label="Saugseitigen Bezugspunkt im Kreislauf angeben" type="checkbox" checked={needsReference} onChange={(event) => onChange({ ...project, loopReference: event.currentTarget.checked })} />
            {needsReference && <BoundaryInputs boundary={project.loopBoundary ?? { kind: 'pipe-section', pressureReference: 'absolute' }} position="loop" atmosphericPressure={project.fluid.atmosphericPressure} solvesPressure={false} onChange={(loopBoundary) => onChange({ ...project, loopBoundary })} />}
          </>}
        </div>} onReset={() => onChange({ ...project, pumpElevation: undefined, loopReference: false, loopBoundary: undefined })} />
      </details>
      </div>
    </details>
  );
}
