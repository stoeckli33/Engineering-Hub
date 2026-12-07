import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { InputField, InputSection, SelectField } from '../../components/FormFields';
import { DataTable } from '../../components/ToolContent';
import { TraceResult } from './CalculationPreview';
import { ComponentPicker, SaveComponent } from './ComponentPicker';
import { analyzePipe, type FittingResult, type PipeResult, type SystemResult } from './hydraulics';
import { FittingVisual, PipeVisual } from './InstallationVisuals';
import { createPipe, newId, type HydraulicProject, type LossElement, type PipeSegment } from './model';
import { positionPipe } from './pipeOrder';
import { PipeSketch } from './PipeSketch';
import { PumpFormulas, PumpValues } from './PumpCalculationParts';
import { PumpFieldRow } from './PumpFieldRow';
import { createFitting, lossCatalog } from './referenceData';
import { QuantityField } from './QuantityField';
import { finite } from './specialHydraulics';
import { formatNumber, units } from './units';
import { useValidationFields } from './validationFields';

const sideLabels = {
  suction: 'Saugseite',
  discharge: 'Druckseite',
  intermediate: 'Zwischenleitung',
} satisfies Record<PipeSegment['side'], string>;

const methodLabels = {
  zeta: 'Verlustbeiwert ζ',
  pressure: 'Vorgegebener Druckverlust Δpᵥ',
  head: 'Vorgegebene Verlusthöhe Hᵥ',
  coefficient: 'Quadratischer Widerstandskoeffizient K',
  diffuser: 'Diffusorgütegrad η',
  kv: 'Durchflusskoeffizient Kv [m³/h bei 1 bar]',
  cv: 'Durchflusskoeffizient Cv (US)',
  'pressure-at-flow': 'Druckverlust am Referenzvolumenstrom',
  'sudden-expansion': 'Plötzliche Erweiterung (Borda–Carnot)',
  crane: 'Äquivalente Länge L_eq/D (Crane)',
  hooper: 'Hooper 2-K',
  darby: 'Darby 3-K',
  contraction: 'Verengung nach Crane',
  'gradual-expansion': 'Konische Erweiterung nach Crane',
  'valve-position': 'Regelventil nach Öffnung und Kennlinie',
} satisfies Record<LossElement['method'], string>;

const methodUnits = {
  zeta: units.number,
  pressure: units.pressure,
  head: units.length,
  coefficient: units.quadratic,
  diffuser: units.percent,
  kv: units.number,
  cv: units.number,
  'pressure-at-flow': units.pressure,
  'sudden-expansion': units.number,
  crane: units.number,
  hooper: units.number,
  darby: units.number,
  contraction: units.number,
  'gradual-expansion': units.number,
  'valve-position': units.number,
} satisfies Record<LossElement['method'], typeof units.number>;

const millimetresFirst = [...units.length].reverse();

interface FittingFieldsProps {
  fitting: LossElement;
  result?: FittingResult;
  onChange: (fitting: LossElement) => void;
  compact?: boolean;
}

export function FittingFields({ fitting, result, onChange, compact }: FittingFieldsProps) {
  const validation = useValidationFields();
  const field = `fitting.${fitting.id}`;
  const catalogEntry = lossCatalog.find((item) => item.id === fitting.kind);
  const { method } = fitting;
  const geometryOnly = method === 'sudden-expansion' || method === 'contraction' || method === 'gradual-expansion';
  const needsOutlet = method === 'diffuser' || geometryOnly;
  const needsAngle = method === 'contraction' || method === 'gradual-expansion';
  const coefficientLabel = method === 'hooper' ? 'K∞' : method === 'darby' ? 'Kᵢ' : method === 'valve-position' ? 'Kvs bei voller Öffnung' : methodLabels[method];

  function changeValue(value: number | undefined) {
    const changedCatalogValue = catalogEntry?.source === fitting.source && value !== (catalogEntry?.defaults?.value ?? catalogEntry?.zeta);
    onChange({ ...fitting, value, source: changedCatalogValue ? '' : fitting.source });
  }

  function changeMethod(next: LossElement['method']) {
    const catalogDefaults = next === catalogEntry?.method ? catalogEntry.defaults : undefined;
    onChange({ ...fitting, method: next,
      laminarCoefficient: undefined, sizeCoefficient: undefined,
      coneAngle: next === 'contraction' ? Math.PI : undefined,
      value: undefined,
      source: next === catalogEntry?.method ? catalogEntry.source ?? '' : '', ...catalogDefaults });
  }

  function changeParameter(key: 'laminarCoefficient' | 'sizeCoefficient', value: number | undefined) {
    const changedPreset = fitting.source === catalogEntry?.source && value !== catalogEntry?.defaults?.[key];
    onChange({ ...fitting, [key]: value, source: changedPreset ? '' : fitting.source });
  }

  const state = validation.has(field + '.') ? 'invalid' : result ? 'valid' : 'pending';
  const inputs = <InputSection title={fitting.name || 'Verlustelement'}>
      <PumpFieldRow fields={[`${field}.count`, `${field}.value`]}>
      <QuantityField label="Anzahl" field={`${field}.count`} value={fitting.count} onValue={(count) => onChange({ ...fitting, count })} />
      <SelectField
        label="Verlustansatz"
        value={fitting.method}
        onChange={(event) => changeMethod(event.currentTarget.value as LossElement['method'])}
      >
        {Object.entries(methodLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </SelectField>
      {!geometryOnly && <QuantityField key={method} label={coefficientLabel} field={`${field}.value`} value={fitting.value} units={methodUnits[method]} onValue={changeValue} />}
      </PumpFieldRow>
      {(method === 'hooper' || method === 'darby') && <PumpFieldRow fields={[`${field}.laminarCoefficient`, `${field}.sizeCoefficient`, `${field}.nominalSizeInches`]}>
        <QuantityField label="K₁" field={`${field}.laminarCoefficient`} value={fitting.laminarCoefficient} onValue={(value) => changeParameter('laminarCoefficient', value)} />
        {method === 'darby' && <>
          <QuantityField label="K_d" field={`${field}.sizeCoefficient`} value={fitting.sizeCoefficient} onValue={(value) => changeParameter('sizeCoefficient', value)} />
          <QuantityField label="Nennweite NPS in Zoll" field={`${field}.nominalSizeInches`} value={fitting.nominalSizeInches} onValue={(nominalSizeInches) => onChange({ ...fitting, nominalSizeInches })} />
        </>}
      </PumpFieldRow>}
      {fitting.method === 'pressure-at-flow' && <QuantityField label="Referenzvolumenstrom Q_ref" field={`${field}.referenceFlow`}
        value={fitting.referenceFlow} units={units.flow} onValue={(referenceFlow) => onChange({ ...fitting, referenceFlow })} />}
      {method === 'valve-position' && <PumpFieldRow fields={[`${field}.opening`, `${field}.valveCharacteristic`, `${field}.rangeability`]}>
        <QuantityField label="Ventilöffnung" units={units.percent} field={`${field}.opening`} value={fitting.opening} onValue={(opening) => onChange({ ...fitting, opening })} />
        <SelectField label="Herstellerkennlinie" value={fitting.valveCharacteristic ?? ''} onChange={(event) => onChange({ ...fitting, valveCharacteristic: (event.currentTarget.value || undefined) as LossElement['valveCharacteristic'] })}>
          <option value="">Kennlinie wählen</option><option value="linear">Linear</option><option value="equal-percentage">Gleichprozentig</option>
        </SelectField>
        {fitting.valveCharacteristic === 'equal-percentage' && <QuantityField label="Stellverhältnis R" field={`${field}.rangeability`} value={fitting.rangeability} onValue={(rangeability) => onChange({ ...fitting, rangeability })} />}
      </PumpFieldRow>}
      <details className="pump-disclosure pipe-wide"><summary>Ergänzungen zum Einbau</summary>
        <div className="pump-compact-fields">
      <InputField label="Bezeichnung des Verlustelements" value={fitting.name} onChange={(event) => onChange({ ...fitting, name: event.currentTarget.value })} />
      <InputField label="Verlustelement aktiviert" type="checkbox" checked={fitting.enabled} onChange={(event) => onChange({ ...fitting, enabled: event.currentTarget.checked })} />
      <InputField label="Quelle des Verlustwerts" placeholder="Zum Beispiel Datenblatt oder eigene Messung" value={fitting.source} onChange={(event) => onChange({ ...fitting, source: event.currentTarget.value })} />
      <SelectField label="Bezug der Geschwindigkeit" value={fitting.reference} onChange={(event) => onChange({ ...fitting, reference: event.currentTarget.value as LossElement['reference'], referenceSize: undefined })}>
        <option value="pipe">Innendurchmesser dieses Abschnitts</option>
        <option value="diameter">Eigener Bezugsdurchmesser</option>
        <option value="area">Eigener Bezugsquerschnitt</option>
      </SelectField>
      <SaveComponent key={fitting.id} fitting={fitting} />
        </div>
      </details>
      {(fitting.reference !== 'pipe' || needsOutlet) && <PumpFieldRow fields={[`${field}.referenceSize`, `${field}.outletArea`]}>
      {fitting.reference === 'diameter' && (
        <QuantityField label="Bezugsdurchmesser" field={`${field}.referenceSize`} value={fitting.referenceSize} units={millimetresFirst} onValue={(referenceSize) => onChange({ ...fitting, referenceSize })} />
      )}
      {fitting.reference === 'area' && (
        <QuantityField label="Bezugsquerschnitt" field={`${field}.referenceSize`} value={fitting.referenceSize} units={units.area} onValue={(referenceSize) => onChange({ ...fitting, referenceSize })} />
      )}
      {needsOutlet && (
        <QuantityField label={fitting.method === 'diffuser' ? 'Diffusor-Austrittsquerschnitt' : 'Austrittsquerschnitt'} field={`${field}.outletArea`} value={fitting.outletArea} units={units.area} onValue={(outletArea) => onChange({ ...fitting, outletArea })} />
      )}
      {needsAngle && <QuantityField label="Gesamter Öffnungswinkel" field={`${field}.coneAngle`} value={fitting.coneAngle}
        units={units.angle} onValue={(coneAngle) => onChange({ ...fitting, coneAngle })} />}
      </PumpFieldRow>}
    </InputSection>;
  if (compact) return inputs;
  return <CalculationTemplate resultsBelowInputs visual={<FittingVisual fitting={fitting} result={result} />}
    onReset={() => { const initial = createFitting(fitting.kind); onChange({ ...initial, id: fitting.id, enabled: fitting.enabled, name: fitting.name }); }}
    formulas={<PumpFormulas ids={['loss']} />} results={<PumpValues state={state} values={[
      ['Verlusthöhe des Einbaus', result?.lossHead, 'm', true], ['Druckverlust des Einbaus', result ? result.pressureLoss / 1000 : undefined, 'kPa'],
    ]} />} status={<CalculationStatus state={state}>{state === 'invalid' ? 'Prüfe die Angaben zum Einbau.'
      : result ? 'Der Verlust ist am gewählten Bezugsquerschnitt ausgewertet.' : fitting.enabled ? 'Der Einbau benötigt gültige Rohr- und Strömungsdaten.' : 'Der Einbau ist deaktiviert.'}</CalculationStatus>}
    trace={result && <div className="pump-stack">{result.trace.map((step) => <TraceResult key={step.label} step={step} state={state} />)}</div>}
    inputs={inputs} />;
}

interface FittingEditorProps {
  fittings: LossElement[];
  result?: PipeResult;
  onChange: (fittings: LossElement[]) => void;
  fittingMove?: { destinations: readonly PipeSegment[]; move: (id: string, destination: string) => void };
  compact?: boolean;
}

export function FittingEditor({ fittings, result, onChange, fittingMove, compact }: FittingEditorProps) {
  const validation = useValidationFields();
  const [addedId, setAddedId] = useState<string>();

  return (
    <div className="pump-stack" data-fitting-editor tabIndex={-1}>
      <h3>Einbauten und Einzelverluste</h3>
      <ComponentPicker onPick={(fitting) => { setAddedId(fitting.id); onChange([...fittings, fitting]); }} />
      {fittings.length > 0 && <DataTable caption="Widerstandsbeiwerte der Einbauten">
        <thead><tr><th scope="col">Komponente</th><th scope="col">Anzahl</th><th scope="col">ζ</th><th scope="col">Σζ am Rohr</th></tr></thead>
        <tbody>{fittings.map((fitting) => {
          const calculated = result?.fittings.find(({ id }) => id === fitting.id);
          const zeta = calculated?.zeta ?? (fitting.method === 'zeta' ? fitting.value : undefined);
          const atPipe = fitting.enabled && finite(zeta) && finite(fitting.count)
            ? calculated && result ? zeta * fitting.count * (result.area / calculated.referenceArea) ** 2
              : fitting.reference === 'pipe' ? zeta * fitting.count : undefined : undefined;
          return <tr key={fitting.id}><th scope="row">{fitting.name}</th><td>{fitting.count ?? '–'}</td><td>{finite(zeta) ? formatNumber(zeta) : '–'}</td><td>{finite(atPipe) ? formatNumber(atPipe) : '–'}</td></tr>;
        })}</tbody>
        <tfoot><tr><th scope="row" colSpan={3}>Gesamt am Rohr</th><td>{finite(result?.fittingZeta ?? undefined) ? formatNumber(result!.fittingZeta!) : '–'}</td></tr></tfoot>
      </DataTable>}
      {fittings.map((fitting, index) => (
        <details className="pump-disclosure" key={fitting.id} open={fitting.id === addedId || validation.has(`fitting.${fitting.id}.`) || undefined}>
          <summary>{fitting.name || `Einbau ${index + 1}`} · {validation.has(`fitting.${fitting.id}.`) ? 'Eingabe prüfen' : fitting.enabled ? 'aktiv' : 'deaktiviert'}</summary>
          <div className="pump-stack">
            <FittingFields compact={compact} fitting={fitting} result={result?.fittings.find(({ id }) => id === fitting.id)} onChange={(next) => onChange(fittings.map((item) => item.id === fitting.id ? next : item))} />
            {fittingMove && fittingMove.destinations.length > 0 && <SelectField label="Einbau in Rohrabschnitt verschieben" value=""
              onChange={(event) => fittingMove.move(fitting.id, event.currentTarget.value)}>
              <option value="">Zielabschnitt auswählen</option>
              {fittingMove.destinations.map((destination) => <option key={destination.id} value={destination.id}>
                {destination.name || 'Rohrabschnitt'} · {sideLabels[destination.side]}
              </option>)}
            </SelectField>}
            <div className="pump-actions">
              <Button variant="secondary" onClick={() => onChange(fittings.filter((item) => item.id !== fitting.id))} aria-label={`${fitting.name || `Einbau ${index + 1}`} entfernen`}>Einbau entfernen</Button>
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}

function PipeFields({ pipe, onChange, result, fittingMove, localOnly, fixedTopology }: {
  pipe: PipeSegment; onChange: (pipe: PipeSegment) => void; result?: PipeResult; fittingMove?: FittingEditorProps['fittingMove']; localOnly?: boolean; fixedTopology?: boolean;
}) {
  const field = `pipe.${pipe.id}`;
  const validation = useValidationFields();
  const state = validation.has(field + '.') ? 'invalid' : result ? 'valid' : 'pending';
  const trace = result?.trace ?? [];
  return (
    <div className="pump-stack">
      <CalculationTemplate resultsBelowInputs visual={<PipeVisual pipe={pipe} result={result} />} formulas={<PumpFormulas ids={['friction', 'loss']} />}
        onReset={() => onChange({ ...pipe, length: undefined, diameter: undefined, roughness: undefined, frictionFactor: undefined,
          startElevation: undefined, endElevation: undefined, frictionMode: 'auto', frictionCorrelation: undefined })}
        results={<PumpValues state={state} values={[
          ['Verlusthöhe des Abschnitts', result?.lossHead, 'm', true], ['Druckverlust des Abschnitts', result ? result.pressureLoss / 1000 : undefined, 'kPa'],
          ['Geschwindigkeit', result?.velocity, 'm/s'], ['Reynolds-Zahl', result?.reynolds, ''],
          ['Darcy-Beiwert λ', result?.frictionFactor ?? undefined, ''], ['Summe ζ bezogen auf den Rohrquerschnitt', result?.fittingZeta ?? undefined, ''],
          ['Rohrreibungsverlust', result?.pipeLossHead, 'm'], ['Einzelwiderstandsverlust', result?.fittingLossHead, 'm'],
        ]} />} status={<CalculationStatus state={state}>{result ? localOnly ? 'Der Abschnitt ist beim eingegebenen Volumenstrom separat ausgewertet.' : 'Der Rohrabschnitt ist im aktuellen Anlagenpunkt ausgewertet.'
          : pipe.enabled ? 'Für diesen Abschnitt liegt noch kein ausgewerteter Anlagenpunkt vor.' : 'Der Rohrabschnitt ist deaktiviert.'}</CalculationStatus>}
        trace={trace.length > 0 && <div className="pump-stack">{trace.filter(({ label }) => label.endsWith(' · Rohrreibungsverlust') || label.endsWith(' · Rohrreibungsdruckverlust'))
          .map((step) => <TraceResult key={step.label} step={step} state={state} />)}</div>}
        inputs={<div className="pump-stack">
      <InputSection title={pipe.name || 'Rohrleitungsabschnitt'}>
        <PumpFieldRow fields={[`${field}.length`]}>
          {!fixedTopology && <SelectField label="Anlagenseite" value={pipe.side} onChange={(event) => onChange({ ...pipe, side: event.currentTarget.value as PipeSegment['side'] })}>
            {Object.entries(sideLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </SelectField>}
          <QuantityField label="Rohrleitungslänge L" field={`${field}.length`} value={pipe.length} units={units.length} onValue={(length) => onChange({ ...pipe, length })} />
        </PumpFieldRow>
        <PumpFieldRow fields={[`${field}.diameter`, `${field}.roughness`, `${field}.frictionFactor`]}>
          <QuantityField label="Rohrinnendurchmesser D" field={`${field}.diameter`} value={pipe.diameter} units={millimetresFirst} onValue={(diameter) => onChange({ ...pipe, diameter })} />
          {pipe.frictionMode === 'auto' ? (
            <QuantityField label="Absolute Rohrrauheit k" field={`${field}.roughness`} value={pipe.roughness} units={millimetresFirst} onValue={(roughness) => onChange({ ...pipe, roughness })} />
          ) : (
            <QuantityField label="Rohrreibungsbeiwert λ" field={`${field}.frictionFactor`} value={pipe.frictionFactor} onValue={(frictionFactor) => onChange({ ...pipe, frictionFactor })} />
          )}
          {pipe.frictionMode === 'auto' && <SelectField label="Verfahren für λ" value={pipe.frictionCorrelation ?? 'colebrook'}
            onChange={(event) => onChange({ ...pipe, frictionCorrelation: event.currentTarget.value as PipeSegment['frictionCorrelation'] })}>
            <option value="colebrook">Colebrook–White</option><option value="churchill">Churchill</option>
            <option value="haaland">Haaland</option><option value="swamee-jain">Swamee–Jain</option>
          </SelectField>}
        </PumpFieldRow>
      </InputSection>
      <details className="pump-disclosure"><summary>Ergänzungen zum Rohrabschnitt</summary><div className="pump-compact-fields">
        <InputField label="Name des Rohrabschnitts" value={pipe.name} onChange={(event) => onChange({ ...pipe, name: event.currentTarget.value })} />
        <InputField label="Rohrabschnitt aktiviert" type="checkbox" checked={pipe.enabled} onChange={(event) => onChange({ ...pipe, enabled: event.currentTarget.checked })} />
        {!fixedTopology && <><InputField label="Startknoten" value={pipe.startNode} onChange={(event) => onChange({ ...pipe, startNode: event.currentTarget.value })} />
        <InputField label="Endknoten" value={pipe.endNode} onChange={(event) => onChange({ ...pipe, endNode: event.currentTarget.value })} /></>}
        <InputField label="Material" value={pipe.material} onChange={(event) => onChange({ ...pipe, material: event.currentTarget.value })} />
        <SelectField label="Darcy-Rohrreibungsbeiwert λ" value={pipe.frictionMode} onChange={(event) => onChange({ ...pipe, frictionMode: event.currentTarget.value as PipeSegment['frictionMode'] })}>
          <option value="auto">Automatisch aus Reynolds-Zahl und Rauheit</option>
          <option value="manual">Manuell eingeben</option>
        </SelectField>
      </div>
      <InputSection title="Höhen des Rohrabschnitts" description="Die Rohrhöhen dienen dem lokalen Druckverlauf. Verwende dasselbe Nullniveau wie an den Bilanzgrenzen.">
        <PumpFieldRow>
        <QuantityField label="Geodätische Anfangshöhe" value={pipe.startElevation} units={units.length} onValue={(startElevation) => onChange({ ...pipe, startElevation })} />
        <QuantityField label="Geodätische Endhöhe" value={pipe.endElevation} units={units.length} onValue={(endElevation) => onChange({ ...pipe, endElevation })} />
        </PumpFieldRow>
        {finite(pipe.startElevation) && finite(pipe.endElevation) && <p className="field-description">Höhenunterschied des Abschnitts Δz = {formatNumber(pipe.endElevation - pipe.startElevation)} m</p>}
      </InputSection>
      </details>
        </div>} />
      <FittingEditor fittings={pipe.fittings} result={result} fittingMove={fittingMove} onChange={(fittings) => onChange({ ...pipe, fittings })} />
    </div>
  );
}

export function PipeEditor({ pipes, onChange, sketch, systemResult, setup }: {
  pipes: PipeSegment[]; onChange: (pipes: PipeSegment[]) => void; sketch?: HydraulicProject; systemResult?: SystemResult;
  setup?: { inputs: ReactNode; visual: ReactNode };
}) {
  const validation = useValidationFields();
  const editorId = useId();
  const [editingId, setEditingId] = useState<string>();
  const [fromSketch, setFromSketch] = useState<string>();
  const jumpToFittings = useRef(false);
  const editor = useRef<HTMLDivElement>(null);
  const selectedIndex = pipes.findIndex((pipe) => pipe.id === editingId);
  const selected = pipes[selectedIndex];
  const selectedResult = systemResult?.pipes.find(({ id }) => id === selected?.id);
  const local = !selectedResult && selected && sketch && !sketch.diagram ? analyzePipe(selected, sketch.flow, sketch.fluid).result : undefined;

  useEffect(() => {
    if (!fromSketch || fromSketch !== editingId) return;
    const destination = jumpToFittings.current ? editor.current?.querySelector<HTMLElement>('[data-fitting-editor]') : editor.current;
    jumpToFittings.current = false;
    destination?.scrollIntoView({ block: 'start' });
    destination?.focus({ preventScroll: true });
    setFromSketch(undefined);
  }, [fromSketch, editingId]);

  function canMove(offset: number) {
    const next = pipes[selectedIndex + offset];
    return Boolean(next && (!sketch || (next.side === 'suction') === (selected?.side === 'suction')));
  }

  function move(offset: number) {
    const target = selectedIndex + offset;
    if (!canMove(offset)) return;

    const ordered = [...pipes];
    [ordered[selectedIndex], ordered[target]] = [ordered[target], ordered[selectedIndex]];
    onChange(ordered);
  }

  function moveFitting(id: string, destination: string) {
    const fitting = selected?.fittings.find((item) => item.id === id);
    const target = pipes.find((pipe) => pipe.id === destination && pipe.id !== selected?.id);
    if (!selected || !fitting || !target) return;
    onChange(pipes.map((pipe) => {
      if (pipe.id === selected.id) return { ...pipe, fittings: pipe.fittings.filter((item) => item.id !== id) };
      return pipe.id === target.id ? { ...pipe, fittings: [...pipe.fittings, fitting] } : pipe;
    }));
    setEditingId(target.id);
    setFromSketch(target.id);
  }

  const pipeTable = pipes.length > 0 && (
        <DataTable caption="Rohrleitungsabschnitte in Strömungsrichtung">
          <thead><tr><th scope="col">Abschnitt</th><th scope="col">Anlagenseite</th><th scope="col">Knoten</th><th scope="col">L (m)</th><th scope="col">D (mm)</th><th scope="col">Status</th><th scope="col">Bearbeitung</th></tr></thead>
          <tbody>
            {pipes.map((pipe, index) => (
              <tr key={pipe.id}>
                <th scope="row">{index + 1}. {pipe.name || 'Rohrabschnitt'}</th>
                <td>{sideLabels[pipe.side]}</td>
                <td>{pipe.startNode || '–'} → {pipe.endNode || '–'}</td>
                <td>{pipe.length !== undefined && Number.isFinite(pipe.length) ? formatNumber(pipe.length) : '–'}</td>
                <td>{pipe.diameter !== undefined && Number.isFinite(pipe.diameter) ? formatNumber(pipe.diameter * 1000) : '–'}</td>
                <td>{validation.has(`pipe.${pipe.id}.`) || pipe.fittings.some(({ id }) => validation.has(`fitting.${id}.`))
                  ? <span className="pump-field-state">Eingabe prüfen</span> : pipe.enabled ? 'Aktiv' : 'Deaktiviert'}</td>
                <td>
                  <Button
                    variant="secondary"
                    aria-label={`${pipe.name || `Abschnitt ${index + 1}`} ${editingId === pipe.id ? 'schliessen' : 'bearbeiten'}`}
                    aria-expanded={editingId === pipe.id}
                    aria-controls={editingId === pipe.id ? editorId : undefined}
                    onClick={() => setEditingId(editingId === pipe.id ? undefined : pipe.id)}
                  >{editingId === pipe.id ? 'Schliessen' : 'Bearbeiten'}</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
  );
  const controls = <div className="pump-stack">
      {setup?.inputs}
      <div className="pump-actions">
        <Button onClick={() => {
          const pipe = createPipe();
          pipe.name = `Rohrleitung ${pipes.length + 1}`;
          pipe.startNode = pipes.at(-1)?.endNode ?? '';
          setEditingId(pipe.id);
          setFromSketch(pipe.id);
          onChange([...pipes, pipe]);
        }}>Rohrabschnitt hinzufügen</Button>
        {sketch && pipes.length > 0 && <Button variant="secondary" onClick={() => {
          const pipe = selected ?? pipes[0];
          jumpToFittings.current = true;
          setEditingId(pipe.id);
          setFromSketch(pipe.id);
        }}>Einbauten bearbeiten</Button>}
        {sketch?.diagram && <p className="field-description">Im Schema folgen Reihenfolge und Anlagenseite den Verbindungen.</p>}
      </div>
      {sketch && <PipeSketch project={sketch} result={systemResult} onMove={sketch.diagram ? undefined : (id, side, before) => onChange(positionPipe(pipes, id, side, before))}
        onEdit={(id) => { setEditingId(id); setFromSketch(id); }} />}
    </div>;
  return (
    <div className="pump-stack">
      {setup ? <div className="pump-resistance-layout">{controls}{setup.visual}</div> : controls}
      {sketch && pipeTable ? <details className="pump-disclosure"><summary>Rohrabschnittsliste</summary>{pipeTable}</details> : pipeTable}
      {selected && (
        <div className="pump-stack" id={editorId} ref={editor} tabIndex={-1}>
          <div className="pump-actions">
            {!sketch?.diagram && <>
              <Button variant="secondary" disabled={!canMove(-1)} onClick={() => move(-1)}>Nach oben</Button>
              <Button variant="secondary" disabled={!canMove(1)} onClick={() => move(1)}>Nach unten</Button>
            </>}
            <Button variant="secondary" onClick={() => {
              const copy = { ...selected, id: newId(), name: `${selected.name || 'Rohrleitung'} (Kopie)`, fittings: selected.fittings.map((fitting) => ({ ...fitting, id: newId() })) };
              setEditingId(copy.id);
              onChange([...pipes.slice(0, selectedIndex + 1), copy, ...pipes.slice(selectedIndex + 1)]);
            }}>Duplizieren</Button>
            <Button variant="secondary" onClick={() => {
              setEditingId(undefined);
              onChange(pipes.filter((pipe) => pipe.id !== selected.id));
            }}>Abschnitt entfernen</Button>
          </div>
          <PipeFields key={selected.id} pipe={selected} result={selectedResult ?? local} localOnly={Boolean(local)} fixedTopology={Boolean(sketch?.diagram)}
            fittingMove={sketch && !sketch.diagram ? { destinations: pipes.filter((pipe) => pipe.id !== selected.id), move: moveFitting } : undefined} onChange={(next) => {
            const updated = pipes.map((pipe) => pipe.id === selected.id ? next : pipe);
            onChange(sketch && (next.side === 'suction') !== (selected.side === 'suction') ? positionPipe(updated, next.id, next.side) : updated);
          }} />
        </div>
      )}
    </div>
  );
}
