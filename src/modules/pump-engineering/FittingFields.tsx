import { useState } from 'react';
import { Button } from '../../components/Button';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { InputField, InputSection, SelectField } from '../../components/FormFields';
import { DataTable } from '../../components/ToolContent';
import { TraceResult } from './CalculationPreview';
import { ComponentPicker, SaveComponent } from './ComponentPicker';
import type { FittingResult, PipeResult } from './hydraulics';
import { FittingVisual } from './InstallationVisuals';
import type { LossElement, PipeSegment } from './model';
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
  sectionDetails?: boolean;
}

export function FittingFields({ fitting, result, onChange, compact, sectionDetails }: FittingFieldsProps) {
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
      referenceFlow: next === 'head' || next === 'pressure-at-flow' ? fitting.referenceFlow : undefined,
      source: fitting.kind === 'custom' ? fitting.source : next === catalogEntry?.method ? catalogEntry.source ?? '' : '', ...catalogDefaults });
  }

  function changeParameter(key: 'laminarCoefficient' | 'sizeCoefficient', value: number | undefined) {
    const changedPreset = fitting.source === catalogEntry?.source && value !== catalogEntry?.defaults?.[key];
    onChange({ ...fitting, [key]: value, source: changedPreset ? '' : fitting.source });
  }

  const state = validation.has(field + '.') ? 'invalid' : result ? 'valid' : 'pending';
  const supplements = <div className="pump-compact-fields">
    <InputField label={sectionDetails ? 'Bauteilbezeichnung' : 'Bezeichnung des Verlustelements'} value={fitting.name}
      onChange={(event) => onChange({ ...fitting, name: event.currentTarget.value })} />
    {sectionDetails && fitting.kind === 'custom' && <>
      <InputField label="Hersteller (optional)" value={fitting.manufacturer ?? ''} onChange={(event) => onChange({ ...fitting, manufacturer: event.currentTarget.value || undefined })} />
      <InputField label="Typ oder Artikelnummer (optional)" value={fitting.article ?? ''} onChange={(event) => onChange({ ...fitting, article: event.currentTarget.value || undefined })} />
      <InputField label="Bemerkung (optional)" value={fitting.notes ?? ''} onChange={(event) => onChange({ ...fitting, notes: event.currentTarget.value || undefined })} />
    </>}
    <InputField label="Verlustelement aktiviert" type="checkbox" checked={fitting.enabled} onChange={(event) => onChange({ ...fitting, enabled: event.currentTarget.checked })} />
    <InputField label="Quelle des Verlustwerts" placeholder="Zum Beispiel Datenblatt oder eigene Messung" value={fitting.source} onChange={(event) => onChange({ ...fitting, source: event.currentTarget.value })} />
    <SelectField label="Bezug der Geschwindigkeit" value={fitting.reference} onChange={(event) => onChange({ ...fitting, reference: event.currentTarget.value as LossElement['reference'], referenceSize: undefined })}>
      <option value="pipe">Innendurchmesser dieses Abschnitts</option>
      <option value="diameter">Eigener Bezugsdurchmesser</option>
      <option value="area">Eigener Bezugsquerschnitt</option>
    </SelectField>
    <SaveComponent key={fitting.id} fitting={fitting} />
  </div>;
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
      {(method === 'pressure-at-flow' || (sectionDetails && method === 'head')) && <QuantityField
        label={method === 'head' ? 'Referenzvolumenstrom Q_ref (optional)' : 'Referenzvolumenstrom Q_ref'} field={`${field}.referenceFlow`}
        description="Bei bekanntem Referenzvolumenstrom wird der Referenzverlust mit (Q / Q_ref)² skaliert."
        value={fitting.referenceFlow} units={units.flow} onValue={(referenceFlow) => onChange({ ...fitting, referenceFlow })} />}
      {method === 'valve-position' && <PumpFieldRow fields={[`${field}.opening`, `${field}.valveCharacteristic`, `${field}.rangeability`]}>
        <QuantityField label="Ventilöffnung" units={units.percent} field={`${field}.opening`} value={fitting.opening} onValue={(opening) => onChange({ ...fitting, opening })} />
        <SelectField label="Herstellerkennlinie" value={fitting.valveCharacteristic ?? ''} onChange={(event) => onChange({ ...fitting, valveCharacteristic: (event.currentTarget.value || undefined) as LossElement['valveCharacteristic'] })}>
          <option value="">Kennlinie wählen</option><option value="linear">Linear</option><option value="equal-percentage">Gleichprozentig</option>
        </SelectField>
        {fitting.valveCharacteristic === 'equal-percentage' && <QuantityField label="Stellverhältnis R" field={`${field}.rangeability`} value={fitting.rangeability} onValue={(rangeability) => onChange({ ...fitting, rangeability })} />}
      </PumpFieldRow>}
      {sectionDetails ? <div className="pipe-wide">{supplements}</div>
        : <details className="pump-disclosure pipe-wide"><summary>Ergänzungen zum Einbau</summary>{supplements}</details>}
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
