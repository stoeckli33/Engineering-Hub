import { Button } from '../../../components/Button';
import { InputField, SelectField } from '../../../components/FormFields';
import { innerDiameter, instantiatePump, materialLibrary, pipeLibrary, pumpLibrary } from '../../../hydraulics/catalogData';
import { diagramBoundary, findFitting, isBoundaryNode, updateDiagramFitting, type BoundarySlot, type DiagramNode } from '../../../hydraulics/diagram';
import type { SystemResult } from '../../../hydraulics/hydraulics';
import { createHydraulicPump, type Boundary, type HydraulicProject, type PipeSegment } from '../../../hydraulics/model';
import { formatNumber, units } from '../../../hydraulics/units';
import { ComponentPicker } from '../ComponentPicker';
import { FittingEditor, FittingFields } from '../FittingFields';
import { PumpCurveInputs } from '../PumpCurveEditor';
import { PumpFieldRow } from '../PumpFieldRow';
import { QuantityField } from '../QuantityField';
import { assignBoundarySlot, changeNode, changePipe, nodeKinds, setNodeBoundary, type Selection } from './diagramEditing';

interface Props {
  project: HydraulicProject;
  selected?: Selection;
  result?: SystemResult;
  onChange: (project: HydraulicProject) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

const mm = [...units.length].reverse();

function PipeProperties({ project, pipe, result, onChange }: Pick<Props, 'project' | 'result' | 'onChange'> & { pipe: PipeSegment }) {
  const update = (values: Partial<PipeSegment>) => onChange(changePipe(project, { ...pipe, ...values }));
  const nodes = project.diagram?.nodes ?? [];
  const known = result?.pipes.find(({ id }) => id === pipe.id);
  return <>
    <InputField label="Rohrleitungsname" value={pipe.name} onChange={(event) => update({ name: event.currentTarget.value })} />
    <PumpFieldRow>
      {(['startNode', 'endNode'] as const).map((field) => <SelectField key={field} label={field === 'startNode' ? 'Startkomponente' : 'Zielkomponente'}
        value={nodes.some(({ id }) => id === pipe[field]) ? pipe[field] : ''}
        onChange={(event) => update({ [field]: event.currentTarget.value })}>
        <option value="">Komponente wählen</option>
        {nodes.filter(({ id }) => id !== (field === 'startNode' ? pipe.endNode : pipe.startNode)).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </SelectField>)}
    </PumpFieldRow>
    <SelectField label="Rohrabmessung aus Bibliothek übernehmen" value="" onChange={(event) => {
      const reference = pipeLibrary.find(({ id }) => id === event.currentTarget.value);
      if (!reference) return;
      const material = materialLibrary.find(({ id }) => id === reference.materialId);
      update({ diameter: innerDiameter(reference), roughness: material?.roughness, material: material?.name ?? '' });
    }}>
      <option value="">DN und Schedule wählen</option>
      {pipeLibrary.map(({ id, dn, schedule, outerDiameter, wall }) => <option key={id} value={id}>DN {dn} · Sch {schedule} · {formatNumber(outerDiameter * 1000)} × {formatNumber(wall * 1000)} mm</option>)}
    </SelectField>
    <PumpFieldRow>
      <QuantityField label="Rohrleitungslänge L" value={pipe.length} units={units.length} onValue={(length) => update({ length })} />
      <QuantityField label="Rohrinnendurchmesser D" value={pipe.diameter} units={mm} onValue={(diameter) => update({ diameter })} />
      <QuantityField label="Absolute Rohrrauheit k" value={pipe.roughness} units={mm} onValue={(roughness) => update({ roughness })} />
      <InputField label="Rohr aktiviert" type="checkbox" checked={pipe.enabled} onChange={(event) => update({ enabled: event.currentTarget.checked })} />
    </PumpFieldRow>
    <details className="pump-disclosure"><summary>Rohrhöhen, Werkstoff und Reibung</summary>
      <PumpFieldRow>
        <QuantityField label="Geodätische Anfangshöhe" value={pipe.startElevation} units={units.length} onValue={(startElevation) => update({ startElevation })} />
        <QuantityField label="Geodätische Endhöhe" value={pipe.endElevation} units={units.length} onValue={(endElevation) => update({ endElevation })} />
        <InputField label="Werkstoff" value={pipe.material} onChange={(event) => update({ material: event.currentTarget.value })} />
        <SelectField label="Rohrreibung λ" value={pipe.frictionMode} onChange={(event) => update({ frictionMode: event.currentTarget.value as PipeSegment['frictionMode'] })}>
          <option value="auto">Automatisch</option><option value="manual">Manuell</option>
        </SelectField>
        {pipe.frictionMode === 'manual'
          ? <QuantityField label="Darcy-Beiwert λ" value={pipe.frictionFactor} onValue={(frictionFactor) => update({ frictionFactor })} />
          : <SelectField label="Verfahren für λ" value={pipe.frictionCorrelation ?? 'colebrook'} onChange={(event) => update({ frictionCorrelation: event.currentTarget.value as PipeSegment['frictionCorrelation'] })}>
            <option value="colebrook">Colebrook–White</option><option value="churchill">Churchill</option><option value="haaland">Haaland</option><option value="swamee-jain">Swamee–Jain</option>
          </SelectField>}
      </PumpFieldRow>
    </details>
    <FittingEditor compact fittings={pipe.fittings} result={known} onChange={(fittings) => update({ fittings })} />
    {known && <p className="plant-design-result">v {formatNumber(known.velocity)} m/s · Re {formatNumber(known.reynolds)} · Δp {formatNumber(known.pressureLoss / 1000)} kPa</p>}
  </>;
}

function NodeProperties({ project, node, onChange, result }: Pick<Props, 'project' | 'onChange' | 'result'> & { node: DiagramNode }) {
  const update = (values: Partial<DiagramNode>) => onChange(changeNode(project, { ...node, ...values }));
  const slot = node.boundarySlot;
  const boundary = diagramBoundary(project, node);
  const updateBoundary = (fields: Partial<Boundary>) => { if (boundary) onChange(setNodeBoundary(project, node, { ...boundary, ...fields })); };
  const fitting = findFitting(project, node);
  const firstPumpId = project.diagram?.nodes.find(({ kind }) => kind === 'pump')?.id;
  return <>
    <p className="field-description">{nodeKinds[node.kind][0]}</p>
    <InputField label="Komponentenname" value={node.name} onChange={(event) => update({ name: event.currentTarget.value })} />
    {isBoundaryNode(node.kind) && <>
      <SelectField label="Bilanzgrenze" value={slot ?? ''} onChange={(event) => onChange(assignBoundarySlot(project, node, (event.currentTarget.value || undefined) as BoundarySlot | undefined))}>
        <option value="">Ohne Zuordnung</option><option value="inlet">Eintritt</option><option value="outlet">Austritt</option>
      </SelectField>
      {boundary && <PumpFieldRow>
        <SelectField label="Art der Randbedingung" value={boundary.kind} onChange={(event) => updateBoundary({ kind: event.currentTarget.value as Boundary['kind'] })}>
          <option value="open-tank">Offener Behälter</option><option value="closed-tank">Geschlossener Behälter</option><option value="pipe-section">Druck im Rohrquerschnitt</option>
          {slot !== 'inlet' && <option value="free-jet">Freier Strahl</option>}
        </SelectField>
        <QuantityField label="Geodätische Höhe" value={boundary.elevation} units={units.length} onValue={(elevation) => updateBoundary({ elevation })} />
        {(boundary.kind === 'pipe-section' || boundary.kind === 'free-jet') && <QuantityField label="Bilanzquerschnitt" value={boundary.area} units={units.area} onValue={(area) => updateBoundary({ area })} />}
        {(boundary.kind === 'pipe-section' || boundary.kind === 'closed-tank') && <>
          <SelectField label="Druckbezug" value={boundary.pressureReference} onChange={(event) => updateBoundary({ pressureReference: event.currentTarget.value as Boundary['pressureReference'], pressure: undefined })}>
            <option value="gauge">Relativdruck</option><option value="absolute">Absolutdruck</option>
          </SelectField>
          <QuantityField label="Statischer Druck" value={boundary.pressure} units={units.pressure} onValue={(pressure) => updateBoundary({ pressure })} />
        </>}
      </PumpFieldRow>}
    </>}
    {node.kind === 'pump' && <PumpProperties project={project} node={node} primary={firstPumpId === node.id} onChange={onChange} />}
    {fitting && <>
      <p className="field-description">{fitting.pipe ? `Widerstand in ${fitting.pipe.name}` : 'Der Widerstand gehört zur einlaufenden Rohrleitung.'}</p>
      <FittingFields compact fitting={fitting.fitting} onChange={(item) => onChange(updateDiagramFitting(project, node, item))} />
    </>}
    {!fitting && ['fitting', 'consumer', 'heat-exchanger'].includes(node.kind) && <ComponentPicker onPick={(item) => onChange(updateDiagramFitting(project, node, item))} />}
    {node.kind === 'measurement' && <p className="plant-design-result">{result ? `Volumenstrom im Strang ${formatNumber(result.flow * 3600)} m³/h` : 'Der Messpunkt erhält Werte nach der Berechnung des Strangs.'}</p>}
  </>;
}

function PumpProperties({ project, node, primary, onChange }: Pick<Props, 'project' | 'onChange'> & { node: DiagramNode; primary: boolean }) {
  const current = primary ? { pump: project.pumpSetup?.primary, elevation: project.pumpElevation, speed: project.pumpSetup?.speeds?.reference } : node.localPump;
  const pump = current?.pump;
  function update(changes: Partial<NonNullable<DiagramNode['localPump']>>) {
    const next = { ...current, ...changes };
    const values = next.pump ?? createHydraulicPump();
    onChange(primary ? { ...project, pumpElevation: next.elevation, pumpSetup: { ...project.pumpSetup, primary: values, speeds: { ...project.pumpSetup?.speeds, reference: next.speed } } }
      : changeNode(project, { ...node, localPump: { ...next, pump: values } }));
  }
  return <>
    {!primary && <p className="field-description">Die Kennlinie bleibt an dieser Pumpe gespeichert. Für die gemeinsame Berechnung mehrerer Pumpenknoten ist ein Netzmodell erforderlich.</p>}
    <QuantityField label="Höhe der Pumpenachse" value={current?.elevation} units={units.length} onValue={(elevation) => update({ elevation })} />
    <SelectField label="Pumpenkennlinie aus Bibliothek übernehmen" value="" onChange={(event) => {
      const model = pumpLibrary.find(({ id }) => id === event.currentTarget.value);
      if (model) update({ pump: instantiatePump(model, pump?.id), speed: model.speed });
    }}><option value="">Kennlinie wählen</option>{pumpLibrary.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</SelectField>
    {pump ? <details className="pump-disclosure"><summary>Stützpunkte der Pumpenkennlinie</summary><div className="pump-stack">
      <QuantityField label="Referenzdrehzahl" value={current?.speed} units={units.speed} onValue={(speed) => update({ speed })} />
      <PumpCurveInputs rows={pump.curve} onRows={(curve) => update({ pump: { ...pump, curve } })} />
    </div></details> : <Button variant="secondary" onClick={() => update({ pump: createHydraulicPump() })}>Pumpendaten erfassen</Button>}
  </>;
}

export function DiagramInspector({ project, selected, result, onChange, onDuplicate, onRemove }: Props) {
  const node = selected?.type === 'node' ? project.diagram?.nodes.find(({ id }) => id === selected.id) : undefined;
  const pipe = selected?.type === 'pipe' ? project.pipes.find(({ id }) => id === selected.id) : undefined;
  return <aside className="plant-design-inspector tool-section pump-stack" aria-labelledby="diagram-properties">
    <h2 id="diagram-properties" className="tool-section-title" tabIndex={-1}>Eigenschaften</h2>
    {!node && !pipe && <p className="field-description">Wähle eine Komponente oder Rohrleitung im Schema.</p>}
    {node && <NodeProperties key={node.id} project={project} node={node} onChange={onChange} result={result} />}
    {pipe && <PipeProperties key={pipe.id} project={project} pipe={pipe} result={result} onChange={onChange} />}
    {(node || pipe) && <div className="pump-actions"><Button variant="secondary" onClick={onDuplicate}>Duplizieren</Button><Button variant="secondary" onClick={onRemove}>Aus Schema entfernen</Button></div>}
  </aside>;
}
