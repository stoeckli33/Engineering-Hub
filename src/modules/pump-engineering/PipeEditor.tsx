import { useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { InputField, InputSection, SelectField } from '../../components/FormFields';
import { DataTable } from '../../components/ToolContent';
import { effectivePipeElevationChange } from '../../hydraulics/elevation';
import { findAdjacentReferencePipe } from '../../hydraulics/fittingReferenceValues';
import { effectivePipeDiameter, pipeDimensionRecord } from '../../hydraulics/pipeReferenceValues';
import { TraceResult } from './CalculationPreview';
import { analyzePipe, type PipeResult, type SystemResult } from './hydraulics';
import { PipeVisual } from './InstallationVisuals';
import { createPipe, isLumpedSuctionActive, type HydraulicProject, type PipeSegment } from './model';
import { duplicatePipe, pipeOrderConflicts, positionPipe } from './pipeOrder';
import { PipeDimensionField, PipeMaterialField, PipeRoughnessField, PipeRoughnessOverride } from './PipeReferenceFields';
import { PipeSketch } from './PipeSketch';
import { PumpValues } from './PumpCalculationParts';
import { QuantityField } from './QuantityField';
import { finite } from './specialHydraulics';
import { SystemFittingEditor } from './SystemFittingEditor';
import { formatNumber, units } from './units';
import { useValidationFields, ValidationFields } from './validationFields';


const sideLabels = {
  suction: 'Saugseite',
  discharge: 'Druckseite',
  intermediate: 'Zwischenleitung',
} satisfies Record<PipeSegment['side'], string>;

const flowRegimes: Record<PipeResult['regime'], string> = {
  stagnant: 'Stillstand', laminar: 'Laminar', transition: 'Übergangsbereich', turbulent: 'Turbulent',
};

function PipeFields({ pipe, onChange, result, localOnly, fixedTopology, connectionIssue, allowSideChange }: {
  pipe: PipeSegment; onChange: (pipe: PipeSegment) => void; result?: PipeResult;
  localOnly: boolean; fixedTopology: boolean; connectionIssue: boolean; allowSideChange: boolean;
}) {
  const field = `pipe.${pipe.id}`;
  const validation = useValidationFields();
  const issue = validation.has(field + '.') || pipe.fittings.some(({ id }) => validation.has(`fitting.${id}.`));
  const invalidGeometry = validation.error(`${field}.elevationChange`);
  const state = pipe.enabled && (invalidGeometry || (issue && !result)) ? 'invalid' : result ? 'valid' : 'pending';
  const trace = result?.trace ?? [];
  const status = !pipe.enabled ? 'Der Rohrabschnitt ist deaktiviert.'
    : invalidGeometry ? 'Prüfe die Höhendifferenz des Rohrabschnitts.'
    : issue && !result ? 'Prüfe die Angaben des Rohrabschnitts und seiner Bauteile.'
    : result?.regime === 'transition' ? 'Der Wert im Übergangsbereich ist eine Näherung.'
    : localOnly ? 'Lokale Auswertung am Projektvolumenstrom.'
    : result ? 'Abschnittsverluste sind am Projektvolumenstrom berechnet.'
    : 'Für die Auswertung werden gültige Rohr- und Strömungsdaten benötigt.';
  return <div className="pump-resistance-layout pipe-section-layout">
    <div className="pump-stack">
      <PipeVisual pipe={pipe} result={result} />
      <InputSection title="Eingabeparameter">
        <QuantityField label="Rohrleitungslänge L" field={`${field}.length`} value={pipe.length} units={units.length}
          onValue={(length) => onChange({ ...pipe, length })} />
        <PipeDimensionField pipe={pipe} onChange={onChange} />
        <QuantityField label="Höhendifferenz des Rohres ΔH" field={`${field}.elevationChange`} value={effectivePipeElevationChange(pipe)}
          description="Ohne Höhenunterschied 0 m eingeben. Steigende Rohrleitung positiv, fallende Rohrleitung negativ."
          units={units.length} onValue={(elevationChange) => onChange({ ...pipe, elevationChange, endElevation: finite(pipe.startElevation) ? undefined : pipe.endElevation })} />
        <PipeRoughnessField pipe={pipe} onChange={onChange} />
      </InputSection>
      <details className="pump-disclosure">
        <summary>Ergänzungen zum Rohrabschnitt</summary>
        <div className="pump-stack">
          <div className="pump-compact-fields">
            <InputField label="Name des Rohrabschnitts" value={pipe.name} onChange={(event) => onChange({ ...pipe, name: event.currentTarget.value })} />
            <label className="pipe-inline-control"><input type="checkbox" checked={pipe.enabled}
              onChange={(event) => onChange({ ...pipe, enabled: event.currentTarget.checked })} /> Rohrabschnitt aktiviert</label>
            <PipeMaterialField pipe={pipe} onChange={onChange} />
            {!fixedTopology && <>
              <InputField label="Startknoten" value={pipe.startNode} error={validation.error(`${field}.startNode`)}
                onChange={(event) => onChange({ ...pipe, startNode: event.currentTarget.value })} />
              <InputField label="Endknoten" value={pipe.endNode} error={validation.error(`${field}.endNode`)}
                onChange={(event) => onChange({ ...pipe, endNode: event.currentTarget.value })} />
            </>}
            {!fixedTopology && allowSideChange && <SelectField label="Anlagenseite" value={pipe.side}
              onChange={(event) => onChange({ ...pipe, side: event.currentTarget.value as PipeSegment['side'] })}>
              {Object.entries(sideLabels).map(([side, label]) => <option key={side} value={side}>{label}</option>)}
            </SelectField>}
          </div>
          {connectionIssue && <p className="field-error">Die Knoten dieses Abschnitts passen an seiner aktuellen Position nicht zur Reihenfolge.</p>}
          {(pipe.frictionMode === 'manual' || (pipe.frictionCorrelation && pipe.frictionCorrelation !== 'colebrook')) &&
            <div className="pump-stack">
              <p className="field-description">Dieser gespeicherte Abschnitt verwendet {pipe.frictionMode === 'manual'
                ? 'einen vorgegebenen Darcy-Rohrreibungsbeiwert' : 'eine alternative Rohrreibungskorrelation'}.</p>
              <div><Button variant="secondary" onClick={() => onChange({ ...pipe, frictionMode: 'auto', frictionCorrelation: undefined })}>
                Automatische Rohrreibung verwenden
              </Button></div>
            </div>}
          <details className="pump-disclosure">
            <summary>Absolute Knotenreferenzen</summary>
            <div className="pump-compact-fields">
              <QuantityField label="Geodätische Anfangshöhe" value={pipe.startElevation} field={`${field}.startElevation`} units={units.length}
                onValue={(startElevation) => onChange({ ...pipe, startElevation })} />
              <QuantityField label="Geodätische Endhöhe" value={pipe.endElevation} field={`${field}.endElevation`} units={units.length}
                onValue={(endElevation) => onChange({ ...pipe, endElevation })} />
            </div>
          </details>
          <PipeRoughnessOverride pipe={pipe} onChange={onChange} />
          <div><Button variant="secondary" onClick={() => onChange({
            ...pipe, length: undefined, diameter: undefined, dimension: undefined, roughness: undefined, roughnessId: undefined,
            elevationChange: undefined, startElevation: undefined, endElevation: undefined,
            frictionMode: 'auto', frictionFactor: undefined, frictionCorrelation: undefined,
          })}>Haupteingaben zurücksetzen</Button></div>
        </div>
      </details>
    </div>
    <section className="calculation-results pipe-section-results" aria-label="Berechnungsergebnisse des Rohrabschnitts">
      <h4>Berechnungsergebnisse</h4>
      <CalculationStatus state={state}>{status}</CalculationStatus>
      <dl className="pump-extra-results"><div><dt>Strömungszustand</dt><dd>{result ? flowRegimes[result.regime] : '–'}</dd></div></dl>
      <PumpValues state={state} values={[
        ['Geschwindigkeit v', result?.velocity, 'm/s'], ['Reynolds-Zahl Re', result?.reynolds, ''],
        ['Rohrverlustbeiwert ζᵣ', result?.frictionZeta ?? undefined, ''],
        ['Rohrreibungsverlust', result?.pipeLossHead, 'm'], ['Verlusthöhe der Armaturen', result?.valveLossHead, 'm'],
        ['Verlusthöhe der Formstücke', result?.formLossHead, 'm'],
        ['Gesamte Verlusthöhe', result?.lossHead, 'm', true], ['Gesamter Druckverlust', result ? result.pressureLoss / 1000 : undefined, 'kPa', true],
      ]} />
      {trace.length > 0 && <details className="pump-disclosure"><summary>Abschnittsrechenweg</summary>
        <div className="pump-stack">{trace.map((step) => <TraceResult key={step.label} step={step} state={state} />)}</div>
      </details>}
    </section>
  </div>;
}

function diameterLabel(pipe: PipeSegment) {
  const diameter = effectivePipeDiameter(pipe);
  const dimension = pipe.dimension?.mode === 'direct' ? undefined : pipeDimensionRecord(pipe);
  const nominal = dimension?.dn ? `DN ${dimension.dn}` : dimension?.nps ? `NPS ${dimension.nps}"` : undefined;
  const value = finite(diameter) ? formatNumber(diameter * 1000) : '–';
  return nominal ? `${value} · ${nominal}` : value;
}

export function PipeEditor({ pipes, onChange, sketch, systemResult, setup }: {
  pipes: PipeSegment[]; onChange: (pipes: PipeSegment[]) => void; sketch?: HydraulicProject; systemResult?: SystemResult;
  setup?: { inputs: ReactNode; visual: ReactNode; formulas: ReactNode };
}) {
  const validation = useValidationFields();
  const issues = useContext(ValidationFields);
  const editorId = useId();
  const fittingsId = useId();
  const [editingId, setEditingId] = useState<string>();
  const [focusRequest, setFocusRequest] = useState<'pipe' | 'fittings'>();
  const [fittingsOpen, setFittingsOpen] = useState(false);
  const editor = useRef<HTMLElement>(null);
  const fittingDisclosure = useRef<HTMLDetailsElement>(null);
  const selectedIndex = pipes.findIndex((pipe) => pipe.id === editingId);
  const selected = pipes[selectedIndex];
  const fixedTopology = Boolean(sketch?.diagram);
  const conflicts = sketch && !fixedTopology ? pipeOrderConflicts(pipes) : new Set<string>();
  const selectedResult = systemResult?.pipes.find(({ id }) => id === selected?.id);
  const adjacentPipe = selected && findAdjacentReferencePipe(selected, pipes);
  const localAnalysis = !selectedResult && selected && sketch && !fixedTopology ? analyzePipe(selected, sketch.flow, sketch.fluid, adjacentPipe) : undefined;
  const local = localAnalysis?.result;
  const selectedIssues = localAnalysis?.issues.length ? [...issues, ...localAnalysis.issues] : issues;

  useEffect(() => {
    if (!focusRequest || !editingId) return;
    const destination = focusRequest === 'fittings' ? fittingDisclosure.current?.querySelector('summary') : editor.current;
    destination?.scrollIntoView?.({ block: 'start' });
    destination?.focus({ preventScroll: true });
    setFocusRequest(undefined);
  }, [focusRequest, editingId]);

  function edit(section: string | undefined, focus?: 'pipe' | 'fittings') {
    setFittingsOpen(focus === 'fittings');
    setEditingId(section);
    setFocusRequest(focus);
  }

  function canMove(offset: number) {
    const next = pipes[selectedIndex + offset];
    return Boolean(next && (!sketch || (next.side === 'suction') === (selected?.side === 'suction')));
  }

  function move(offset: number) {
    const target = selectedIndex + offset;
    if (!canMove(offset)) return;
    const order = [...pipes];
    [order[selectedIndex], order[target]] = [order[target], order[selectedIndex]];
    onChange(order);
  }

  function add() {
    const pipe = createPipe();
    const previous = pipes.filter(({ side }) => side !== 'suction').at(-1);
    pipe.name = `Rohrleitung ${pipes.length + 1}`;
    pipe.startNode = previous?.endNode ?? '';
    onChange([...pipes, pipe]);
    edit(pipe.id, 'pipe');
  }

  function changePipe(next: PipeSegment) {
    const updated = pipes.map((pipe) => pipe.id === next.id ? next : pipe);
    const previous = pipes.find((pipe) => pipe.id === next.id);
    onChange(sketch && previous && (next.side === 'suction') !== (previous.side === 'suction') ? positionPipe(updated, next.id, next.side) : updated);
  }

  function remove(pipe: PipeSegment) {
    if (pipe.id === editingId) edit(undefined);
    onChange(pipes.filter(({ id }) => id !== pipe.id));
  }

  function duplicate(pipe: PipeSegment, index: number) {
    const copy = duplicatePipe(pipe);
    onChange([...pipes.slice(0, index + 1), copy, ...pipes.slice(index + 1)]);
    edit(copy.id, 'pipe');
  }

  function moveFitting(id: string, destination: string) {
    const fitting = selected?.fittings.find((item) => item.id === id);
    const target = pipes.find((pipe) => pipe.id === destination && pipe.id !== selected?.id);
    if (!selected || !fitting || !target) return;
    onChange(pipes.map((pipe) => {
      if (pipe.id === selected.id) return { ...pipe, fittings: pipe.fittings.filter((item) => item.id !== id) };
      return pipe.id === target.id ? { ...pipe, fittings: [...pipe.fittings, fitting] } : pipe;
    }));
    edit(target.id, 'fittings');
  }

  const pipeTable = pipes.length === 0 ? <p className="field-description">Die Liste enthält noch keine Rohrabschnitte.</p> : (
    <DataTable caption="Rohrleitungsabschnitte in Strömungsrichtung">
      <thead><tr><th scope="col">Abschnitt</th><th scope="col">Seite</th><th scope="col">L (m)</th><th scope="col">Dᵢ (mm)</th>
        <th scope="col">Bauteile</th><th scope="col">Hᵥ (m)</th><th scope="col">Status</th><th scope="col">Bearbeitung</th></tr></thead>
      <tbody>{pipes.map((pipe, index) => {
        const name = pipe.name || `Abschnitt ${index + 1}`;
        const loss = systemResult?.pipes.find(({ id }) => id === pipe.id)?.lossHead;
        const invalid = validation.has(`pipe.${pipe.id}.`) || pipe.fittings.some(({ id }) => validation.has(`fitting.${id}.`));
        return <tr key={pipe.id} data-selected={editingId === pipe.id}>
          <th scope="row">{index + 1}. {name}</th>
          <td>{sideLabels[pipe.side]}</td>
          <td>{finite(pipe.length) ? formatNumber(pipe.length) : '–'}</td>
          <td>{diameterLabel(pipe)}</td>
          <td>{pipe.fittings.length}</td>
          <td>{finite(loss) ? formatNumber(loss) : '–'}</td>
          <td><label className="pipe-inline-control">
            <input type="checkbox" aria-label={`${name} aktivieren`} checked={pipe.enabled}
              onChange={(event) => changePipe({ ...pipe, enabled: event.currentTarget.checked })} />
            {invalid ? <span className="pump-field-state">Eingabe prüfen</span> : pipe.enabled ? 'Aktiv' : 'Deaktiviert'}
          </label></td>
          <td><div className="pump-actions pipe-table-actions">
            <Button variant="secondary" aria-label={`${name} ${editingId === pipe.id ? 'schliessen' : 'bearbeiten'}`}
              aria-expanded={editingId === pipe.id} aria-controls={editingId === pipe.id ? editorId : undefined}
              onClick={() => edit(editingId === pipe.id ? undefined : pipe.id, editingId === pipe.id ? undefined : 'pipe')}>
              {editingId === pipe.id ? 'Schliessen' : 'Bearbeiten'}
            </Button>
            {!fixedTopology && <>
              <Button variant="secondary" aria-label={`${name} duplizieren`} onClick={() => duplicate(pipe, index)}>Duplizieren</Button>
              <Button variant="secondary" aria-label={`${name} entfernen`} onClick={() => remove(pipe)}>Entfernen</Button>
            </>}
          </div></td>
        </tr>;
      })}</tbody>
    </DataTable>
  );
  return <div className="pump-stack">
    {setup && <CalculationTemplate inputTitle={false} visual={setup.visual} inputs={setup.inputs}
      formulas={<div className="pump-stack">{setup.formulas}{sketch?.resistance.mode === 'sections' && <section className="pump-stack" aria-label="Rohrrauigkeiten">
        <h4 className="technical-visual-title">Rohrrauigkeiten</h4>
        {selected
          ? <><p className="field-description">{selected.name || 'Ausgewählter Rohrabschnitt'}</p>
            <PipeRoughnessField pipe={selected} onChange={changePipe} /></>
          : <p className="field-description">Wähle einen Rohrabschnitt zur Anzeige der Rauigkeitsreferenz nach KSB, Tabelle 3.</p>}
      </section>}</div>} />}
    {sketch && <PipeSketch project={sketch} selectedId={editingId} editorId={editorId} conflicts={conflicts}
      onMove={fixedTopology ? undefined : (id, side, before) => onChange(positionPipe(pipes, id, side, before))}
      onEdit={(id) => edit(id, 'pipe')} />}
    {sketch ? <details className="pump-disclosure"><summary>Rohrabschnittsliste</summary>{pipeTable}</details> : pipeTable}
    <div className="pump-actions">
      {!fixedTopology && <Button onClick={add}><span aria-hidden="true">+</span> Rohrabschnitt hinzufügen</Button>}
      {pipes.length > 0 && <Button variant="secondary" aria-expanded={Boolean(selected && fittingsOpen)}
        aria-controls={selected ? fittingsId : undefined} onClick={() => edit((selected ?? pipes[0]).id, 'fittings')}>
        Armaturen und Formstücke bearbeiten
      </Button>}
    </div>
    {selected && <section className="pump-stack" id={editorId} ref={editor} tabIndex={-1} aria-label={selected.name || 'Rohrabschnitt bearbeiten'}>
      <div className="pipe-editor-heading">
        <h3>{selected.name || 'Rohrabschnitt'}</h3>
        <div className="pump-actions">
          {!fixedTopology && <>
            <Button variant="secondary" disabled={!canMove(-1)} onClick={() => move(-1)}>Nach oben</Button>
            <Button variant="secondary" disabled={!canMove(1)} onClick={() => move(1)}>Nach unten</Button>
          </>}
          <Button variant="secondary" onClick={() => edit(undefined)}>Bearbeitung schliessen</Button>
        </div>
      </div>
      <ValidationFields.Provider value={selectedIssues}>
        <PipeFields key={selected.id} pipe={selected} result={selectedResult ?? local} localOnly={Boolean(local)}
          fixedTopology={fixedTopology} connectionIssue={conflicts.has(selected.id)} allowSideChange={Boolean(sketch)} onChange={changePipe} />
        <details className="pump-disclosure" id={fittingsId} ref={fittingDisclosure} open={fittingsOpen}
          onToggle={(event) => setFittingsOpen(event.currentTarget.open)}>
          <summary>Armaturen und Formstücke</summary>
          {sketch && isLumpedSuctionActive(sketch.resistance) && selected.side === 'suction' &&
            <p className="field-description">Für die Anlagenbilanz sind pauschale Saugverluste aktiviert.</p>}
          <SystemFittingEditor key={selected.id} pipe={selected} adjacentPipe={adjacentPipe} result={selectedResult ?? local} onChange={changePipe}
            fittingMove={sketch && !fixedTopology ? { destinations: pipes.filter(({ id }) => id !== selected.id), move: moveFitting } : undefined} />
        </details>
      </ValidationFields.Provider>
    </section>}
  </div>;
}
