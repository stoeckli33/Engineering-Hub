import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import type { ToolModuleProps } from '../../../app/toolRegistryTypes';
import { Button } from '../../../components/Button';
import { InputField, SelectField } from '../../../components/FormFields';
import { calculateSystem } from '../../../hydraulics/hydraulics';
import { mediumReferences } from '../../../hydraulics/catalogData';
import { connectDiagramNodes, removeDiagramItems, type DiagramKind } from '../../../hydraulics/diagram';
import type { HydraulicProject, LossElement } from '../../../hydraulics/model';
import { formatNumber, units } from '../../../hydraulics/units';
import { ToolPage } from '../../../pages/ToolPage';
import { ComponentPicker } from '../ComponentPicker';
import { plantProjectsPath } from '../paths';
import { setProject, useProjectLibrary } from './designProjects';
import { PumpFieldRow } from '../PumpFieldRow';
import { QuantityField } from '../QuantityField';
import { ValidationFields } from '../validationFields';
import { buildPumpCurve, findPumpOperatingPoints } from '../pumpCharacteristics';
import { DiagramCanvas, canvasHeight, canvasWidth, componentDragType, initialView, type CanvasMode } from './DiagramCanvas';
import { DiagramInspector } from './DiagramInspector';
import { changeNode, duplicateSelection, nodeKinds, placeNode, snap, type Point, type Selection } from './diagramEditing';

function Editor({ project, persisted }: { project: HydraulicProject; persisted: boolean }) {
  const [selected, setSelected] = useState<Selection>();
  const [mode, setMode] = useState<CanvasMode>('select');
  const [kind, setKind] = useState<DiagramKind>('open-tank');
  const [part, setPart] = useState<LossElement>();
  const [view, setView] = useState(initialView);
  const [useGrid, setUseGrid] = useState(true);
  const [values, setValues] = useState(true);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [notice, setNotice] = useState('');
  const history = useRef<{ undo: HydraulicProject[]; redo: HydraulicProject[] }>({ undo: [], redo: [] });
  const analysis = useMemo(() => calculateSystem(project), [project]);
  const nodes = project.diagram?.nodes ?? [];
  const { result } = analysis;
  const operational = useMemo(() => {
    if (!result || (!project.diagram && project.pumpSetup?.useCombined)) return undefined;
    const curve = buildPumpCurve(project.pumpSetup?.primary.curve.map(({ values }) => values) ?? []).curve;
    return curve ? findPumpOperatingPoints(project, curve).points : undefined;
  }, [project, result]);

  function commit(next: HydraulicProject) {
    if (next === project) return;
    history.current.undo = [...history.current.undo.slice(-79), project];
    history.current.redo = [];
    setProject(next);
  }

  function step(direction: 'undo' | 'redo') {
    const next = history.current[direction].pop();
    if (!next) return;
    history.current[direction === 'undo' ? 'redo' : 'undo'].push(project);
    setProject(next);
    setFrom(''); setTo(''); setMode('select');
    setNotice(direction === 'undo' ? 'Änderung rückgängig gemacht.' : 'Änderung wiederhergestellt.');
  }

  function changeMode(next: CanvasMode) { setMode(next); setFrom(''); setTo(''); setNotice(''); }

  function place(point: Point) {
    const fitting = kind === 'fitting' ? part : undefined;
    if (kind === 'fitting' && !fitting) return;
    const placed = placeNode(project, kind, point, fitting);
    commit(placed.project);
    setSelected({ type: 'node', id: placed.node.id });
    setPart(undefined);
    changeMode('select');
  }

  function defaultPoint() {
    const center = { x: (canvasWidth / 2 - view.x) / view.scale, y: (canvasHeight / 2 - view.y) / view.scale };
    if (useGrid) { center.x = snap(center.x); center.y = snap(center.y); }
    let offset = 0;
    while (nodes.some((node) => Math.abs(node.x - center.x - offset) < 60 && Math.abs(node.y - center.y) < 55)) offset += 80;
    return { x: center.x + offset, y: center.y };
  }

  function connect(start: string, finish: string, bypass: boolean) {
    const next = connectDiagramNodes(project, start, finish, bypass);
    if (next === project) { setNotice('Wähle zwei verschiedene Komponenten.'); return; }
    commit(next);
    setSelected({ type: 'pipe', id: next.pipes.at(-1)!.id });
    changeMode('select');
  }

  function chooseNode(id: string) {
    if (mode !== 'connect' && mode !== 'bypass') { setSelected({ type: 'node', id }); return; }
    if (!from) { setFrom(id); return; }
    connect(from, id, mode === 'bypass');
  }

  function moveNode(id: string, point: Point) {
    const node = nodes.find((item) => item.id === id);
    if (node && (node.x !== point.x || node.y !== point.y)) commit(changeNode(project, { ...node, ...point }));
  }

  function duplicate() {
    if (!selected) return;
    const next = duplicateSelection(project, selected);
    if (!next) return;
    commit(next.project);
    setSelected('node' in next ? { type: 'node', id: next.node.id } : { type: 'pipe', id: next.pipe.id });
  }

  function remove() {
    if (!selected) return;
    commit(removeDiagramItems(project, new Set(selected.type === 'pipe' ? [selected.id] : []), selected.type === 'node' ? selected.id : undefined));
    setSelected(undefined);
  }

  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('input, select, textarea, [contenteditable]')) return;
    const action = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && (action === 'z' || action === 'y')) {
      event.preventDefault(); step(action === 'y' || event.shiftKey ? 'redo' : 'undo');
    } else if (action === 'delete' || action === 'backspace') { event.preventDefault(); remove(); }
    else if (action === 'escape') { changeMode('select'); setSelected(undefined); }
  }

  function zoom(factor: number) {
    const scale = Math.min(3, Math.max(0.3, view.scale * factor));
    const ratio = scale / view.scale;
    setView({ scale, x: canvasWidth / 2 - (canvasWidth / 2 - view.x) * ratio, y: canvasHeight / 2 - (canvasHeight / 2 - view.y) * ratio });
  }

  function fit() {
    if (!nodes.length) { setView(initialView); return; }
    const xs = nodes.map(({ x }) => x);
    const ys = nodes.map(({ y }) => y);
    const left = Math.min(...xs); const right = Math.max(...xs);
    const top = Math.min(...ys); const bottom = Math.max(...ys);
    const scale = Math.min(1.5, canvasWidth / (right - left + 220), canvasHeight / (bottom - top + 180));
    setView({ scale, x: canvasWidth / 2 - (left + right) * scale / 2, y: canvasHeight / 2 - (top + bottom) * scale / 2 });
  }

  const selectionMode = mode === 'connect' || mode === 'bypass';
  const hint = mode === 'place' ? 'Wähle die Position der neuen Komponente auf der Zeichenfläche.' : selectionMode
    ? from ? 'Wähle die Zielkomponente in Fliessrichtung.' : 'Wähle zuerst die Startkomponente.' : mode === 'pan'
      ? 'Ziehe die Zeichenfläche, um den Ausschnitt zu verschieben.' : '';
  const unconnected = project.pipes.filter((pipe) => ![pipe.startNode, pipe.endNode].every((id) => nodes.some((node) => node.id === id)));

  return <div className="pump-stack" onKeyDown={keyboard}>
    <section className="tool-section pump-stack" aria-labelledby="design-editor-project">
      <h2 className="tool-section-title" id="design-editor-project">Aktives Projekt</h2>
      <PumpFieldRow>
        <InputField label="Projektname" value={project.name} onChange={(event) => commit({ ...project, name: event.currentTarget.value })} />
        <QuantityField label="Volumenstrom Q" units={units.flow} value={project.flow} onValue={(flow) => commit({ ...project, flow })} />
      </PumpFieldRow>
      <nav className="plant-design-project-links" aria-label="Aktives Anlagenprojekt">
        <Link to={plantProjectsPath}>Projekte und Vorlagen</Link>
      </nav>
      <details className="pump-disclosure"><summary>Fördermedium</summary>
        <div className="pump-stack">
          <InputField label="Bezeichnung des Fördermediums" value={project.fluid.name} onChange={(event) => commit({ ...project, fluid: { ...project.fluid, name: event.currentTarget.value } })} />
          <PumpFieldRow>
            <QuantityField label="Dichte ρ" units={units.density} value={project.fluid.density} onValue={(density) => commit({ ...project, fluid: { ...project.fluid, density } })} />
            <QuantityField label={project.fluid.viscosityKind === 'dynamic' ? 'Dynamische Viskosität μ' : 'Kinematische Viskosität ν'}
              units={project.fluid.viscosityKind === 'dynamic' ? units.dynamicViscosity : units.kinematicViscosity} value={project.fluid.viscosity}
              onValue={(viscosity) => commit({ ...project, fluid: { ...project.fluid, viscosity } })} />
            <QuantityField label="Atmosphärendruck (absolut)" units={units.pressure} value={project.fluid.atmosphericPressure}
              onValue={(atmosphericPressure) => commit({ ...project, fluid: { ...project.fluid, atmosphericPressure } })} />
          </PumpFieldRow>
          <div className="pump-actions">{mediumReferences.map(({ id, fluid }) => <Button key={id} variant="secondary" onClick={() => commit({ ...project, fluid: { ...fluid } })}>{fluid.name} übernehmen</Button>)}</div>
        </div>
      </details>
      {!persisted && <p role="status">Der Browser konnte die Änderungen nicht dauerhaft speichern. Exportiere das Projekt als JSON.</p>}
    </section>
    {!project.diagram ? <section className="tool-section pump-stack">
      <p>Dieses Projekt enthält Berechnungsdaten. Auf der Zeichenfläche kannst du diese Rohrabschnitte mit selbst platzierten Komponenten verbinden.</p>
      <Button onClick={() => commit({ ...project, diagram: { nodes: [] }, resistance: { ...project.resistance, mode: 'sections' } })}>Zeichenfläche für dieses Projekt öffnen</Button>
    </section> : <div className="plant-design-layout">
      <section className="tool-section pump-stack plant-design-workspace" aria-labelledby="design-canvas-heading">
        <h2 className="tool-section-title" id="design-canvas-heading">Anlagenschema</h2>
        <div className="plant-design-field-action">
          <SelectField label="Komponente" value={kind} onChange={(event) => {
            setKind(event.currentTarget.value as DiagramKind); setPart(undefined); changeMode('select');
          }}>
            {Object.entries(nodeKinds).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}
          </SelectField>
          <div className="plant-design-placement">
            <Button variant="secondary" disabled={kind === 'fitting' && !part} onClick={() => changeMode('place')} aria-pressed={mode === 'place'} draggable
              onDragStart={(event) => { event.dataTransfer.effectAllowed = 'copy'; event.dataTransfer.setData(componentDragType, kind); }}>Auf Zeichenfläche platzieren</Button>
            <Button variant="secondary" disabled={kind === 'fitting' && !part} onClick={() => place(defaultPoint())}>In Ansicht einfügen</Button>
          </div>
        </div>
        {kind === 'fitting' && <ComponentPicker action="Bauteil zur Platzierung wählen" onPick={(item) => { setPart(item); changeMode('place'); }} />}
        <div className="plant-design-toolbar" role="group" aria-label="Zeichenwerkzeuge">
          <Button variant="secondary" aria-pressed={mode === 'select'} onClick={() => changeMode('select')}>Auswählen</Button>
          <Button variant="secondary" disabled={nodes.length < 2} aria-pressed={mode === 'connect'} onClick={() => changeMode(mode === 'connect' ? 'select' : 'connect')}>Rohr verbinden</Button>
          <Button variant="secondary" disabled={nodes.length < 2} aria-pressed={mode === 'bypass'} onClick={() => changeMode(mode === 'bypass' ? 'select' : 'bypass')}>Bypass verbinden</Button>
          <Button variant="secondary" aria-pressed={mode === 'pan'} onClick={() => changeMode(mode === 'pan' ? 'select' : 'pan')}>Ansicht verschieben</Button>
          <Button variant="secondary" disabled={!history.current.undo.length} onClick={() => step('undo')}>Rückgängig</Button>
          <Button variant="secondary" disabled={!history.current.redo.length} onClick={() => step('redo')}>Wiederholen</Button>
        </div>
        <DiagramCanvas project={project} result={result} {...{ view, mode, selection: selected, from, useGrid, showValues: values }}
          onView={setView} onPlace={place} onBlank={(point) => { if (mode === 'place') place(point); else if (mode === 'select') setSelected(undefined); }}
          onNode={chooseNode} onPipe={(id) => setSelected({ type: 'pipe', id })} onMove={moveNode} />
        {hint && <p className="field-description" role="status">{hint}</p>}
        {selectionMode && <div className="plant-design-field-action">
          <PumpFieldRow>
            <SelectField label="Von Komponente" value={from} onChange={(event) => setFrom(event.currentTarget.value)}><option value="">Start wählen</option>{nodes.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</SelectField>
            <SelectField label="Zu Komponente" value={to} onChange={(event) => setTo(event.currentTarget.value)}><option value="">Ziel wählen</option>{nodes.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</SelectField>
          </PumpFieldRow>
          <Button disabled={!from || !to || from === to} onClick={() => connect(from, to, mode === 'bypass')}>Verbindung erstellen</Button>
        </div>}
        <div className="plant-design-view-options">
          <div className="pump-actions" role="group" aria-label="Zoom und Ausschnitt">
            <Button variant="secondary" aria-label="Zeichenfläche verkleinern" onClick={() => zoom(0.8)}>−</Button>
            <Button variant="secondary" aria-label="Zeichenfläche vergrössern" onClick={() => zoom(1.25)}>+</Button>
            <Button variant="secondary" onClick={fit}>Alles anzeigen</Button>
          </div>
          <div className="pump-actions" role="group" aria-label="Anzeige auf der Zeichenfläche">
            <label className="plant-design-toggle"><input className="field-control" type="checkbox" checked={useGrid} onChange={(event) => setUseGrid(event.currentTarget.checked)} />Fangraster</label>
            <label className="plant-design-toggle"><input className="field-control" type="checkbox" checked={values} onChange={(event) => setValues(event.currentTarget.checked)} />Parameter und Ergebnisse</label>
          </div>
          <Button className="plant-design-jump" variant="secondary" disabled={!selected} onClick={() => {
            const heading = document.getElementById('diagram-properties');
            heading?.scrollIntoView({ block: 'start' });
            heading?.focus({ preventScroll: true });
          }}>Zu den Eigenschaften</Button>
        </div>
        {notice && <p role="status" className="field-description">{notice}</p>}
        {unconnected.length > 0 && <details className="pump-disclosure"><summary>Rohrleitungen mit offenen Verbindungen ({unconnected.length})</summary>
          <div className="pump-actions">{unconnected.map(({ id, name }) => <Button key={id} variant="secondary" onClick={() => setSelected({ type: 'pipe', id })}>{name} bearbeiten</Button>)}</div>
        </details>}
      </section>
      <ValidationFields.Provider value={analysis.issues}><DiagramInspector project={project} selected={selected} result={result} onChange={commit} onDuplicate={duplicate} onRemove={remove} /></ValidationFields.Provider>
    </div>}
    <section className="tool-section pump-stack" aria-labelledby="design-editor-result">
      <h2 className="tool-section-title" id="design-editor-result">Hydraulisches Ergebnis</h2>
      {result && <div className="plant-design-results">
        <p>{project.target === 'head' || project.target === 'loss' ? 'Förderhöhe' : 'Bilanzhöhe'} <strong>{formatNumber(result.head)} m</strong></p>
        <p>Druckverlust <strong>{formatNumber(result.pressureLoss / 1000)} kPa</strong></p>
        {operational?.length === 1 && <p>Ist-Betriebspunkt <strong>{formatNumber(operational[0].flow * 3600)} m³/h · {formatNumber(operational[0].head)} m</strong></p>}
      </div>}
      {analysis.issues.length > 0 && <ul className="pump-status-list" aria-label="Hinweise zur Berechnung">{analysis.issues.map(({ message, severity }, index) =>
        <li className={severity === 'error' || severity === 'critical' ? 'plant-design-error' : undefined} key={`${index}-${message}`}>{message}</li>)}</ul>}
    </section>
  </div>;
}

export function DesignEditorPage({ tool }: ToolModuleProps) {
  const { activeId, entries, persisted } = useProjectLibrary();
  const project = entries.find(({ id }) => id === activeId)!.project;
  return <ToolPage title={tool.title} description={tool.description} className="plant-design pump-workspace">
    <Editor key={activeId} project={project} persisted={persisted} />
  </ToolPage>;
}
