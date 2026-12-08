import { Button } from '../../components/Button';
import { InputField, SelectField } from '../../components/FormFields';
import { ksbSelectingPumps, pipeRoughnessCatalog } from '../../hydraulics/ksbRoughnessData';
import { effectivePipeRoughness, pipeDimensionRecord, pipeDimensionValues, pipeRoughnessRecord } from '../../hydraulics/pipeReferenceValues';
import { materialProducts, pipeMaterialCatalog } from '../../hydraulics/rffMaterialData';
import { pipeDimensionCatalog, rffReference, type PipeDimensionRecord } from '../../hydraulics/rffPipeData';
import type { PipeSegment } from './model';
import { QuantityField } from './QuantityField';
import { formatNumber, units } from './units';
import './reference-layout.css';

type PipeFieldProps = { pipe: PipeSegment; onChange: (pipe: PipeSegment) => void };

const millimetresFirst = [...units.length].reverse();
const roughnessUnits = [...millimetresFirst, { label: 'µm', factor: 1e-6 }];
const nominalSizes = [...new Map(pipeDimensionCatalog.map((record) => [record.nominalId, record])).values()];

function nominalLabel({ dn, nps }: PipeDimensionRecord) {
  return [dn === undefined ? undefined : 'DN ' + dn, nps ? 'NPS ' + nps + '"' : undefined].filter(Boolean).join(' / ');
}

export function ReferenceValue({ children }: { children: React.ReactNode }) {
  return <span className="pump-reference-value"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 1 0-6-6l-2 2m3 5a4 4 0 0 0-6 0l-3 3a4 4 0 1 0 6 6l2-2" />
  </svg>{children}</span>;
}

export function PipeDimensionField({ pipe, onChange }: PipeFieldProps) {
  const dimension = pipe.dimension;
  const nominal = dimension !== undefined && dimension.mode !== 'direct';
  const record = pipeDimensionRecord(pipe);
  const values = pipeDimensionValues(pipe);
  const nominalRecords = pipeDimensionCatalog.filter(({ nominalId }) => nominalId === record?.nominalId);
  const families = [...new Set(nominalRecords.map(({ family }) => family))];
  const seriesOptions = nominalRecords.filter(({ family }) => family === record?.family);
  const field = 'pipe.' + pipe.id + '.diameter';
  const overridden = dimension?.outerDiameter !== undefined || dimension?.wall !== undefined || dimension?.innerDiameter !== undefined;

  return <div className="pump-reference-fields">
    <div className="pump-reference-controls">
      <SelectField label="Durchmessermodus" value={nominal ? 'nominal' : 'direct'} onChange={(event) => {
        const mode = event.currentTarget.value === 'direct' ? 'direct' : undefined;
        onChange({ ...pipe, dimension: { ...dimension, mode } });
      }}>
        <option value="direct">D</option><option value="nominal">DN / NPS</option>
      </SelectField>
      {nominal ? <SelectField label="Nennweite DN / NPS" value={record?.nominalId ?? ''} onChange={(event) => {
        const options = pipeDimensionCatalog.filter(({ nominalId }) => nominalId === event.currentTarget.value);
        const match = options.find(({ family, series }) => family === record?.family && series === record.series)
          ?? options.find(({ family }) => family === record?.family) ?? options.find(({ family }) => family === 'ISO') ?? options[0];
        onChange({ ...pipe, dimension: { ...dimension, recordId: match?.id } });
      }}>
        <option value="">Nennweite wählen</option>
        {nominalSizes.map((option) => <option value={option.nominalId} key={option.nominalId}>{nominalLabel(option)}</option>)}
      </SelectField> : <QuantityField label="Rohrinnendurchmesser D" field={field} value={pipe.diameter} units={millimetresFirst} onValue={(diameter) => onChange({ ...pipe, diameter })} />}
    </div>
    {nominal && <>
      {record && <div className="pump-reference-controls">
        <SelectField label="Abmessungsreihe" value={record.family} onChange={(event) => {
          const options = nominalRecords.filter(({ family }) => family === event.currentTarget.value);
          const match = options.find(({ series }) => series === record.series) ?? options[0];
          onChange({ ...pipe, dimension: { ...dimension, recordId: match?.id } });
        }}>
          {families.map((family) => <option key={family}>{family}</option>)}
        </SelectField>
        <SelectField label={record.family === 'ASME' ? 'Schedule' : 'Wanddickenreihe'} value={record.id}
          onChange={(event) => onChange({ ...pipe, dimension: { ...dimension, recordId: event.currentTarget.value } })}>
          {seriesOptions.map((option) => <option value={option.id} key={option.id}>{option.series}</option>)}
        </SelectField>
      </div>}
      {values.invalid ? <p className="field-error" role="status">Durchmesser und Wandstärke ergeben keine gültige Rohrgeometrie.</p> :
        values.innerDiameter !== undefined && <p className="field-description">{overridden ? 'Manuell überschrieben · ' : null}
          {overridden ? <strong>Dᵢ {formatNumber(values.innerDiameter * 1000)} mm</strong> : <ReferenceValue>Dᵢ {formatNumber(values.innerDiameter * 1000)} mm</ReferenceValue>}
          {values.outerDiameter !== undefined && ' · Dₐ ' + formatNumber(values.outerDiameter * 1000) + ' mm'}
          {values.wall !== undefined && ' · s ' + formatNumber(values.wall * 1000) + ' mm'}
          {record && ' · ' + record.standard}
        </p>}
      {record?.family === 'EN' && <p className="field-description">Abmessungen für Schweissformstücke nach DIN EN 10253-2.</p>}
      <details className="pump-disclosure"><summary>Tabellenabmessungen manuell überschreiben</summary>
        <div className="pump-reference-fields">
          <p className="field-description">Leere Felder übernehmen den Tabellenwert. Die Wanddicke dient der Geometrie und Hydraulik.</p>
          {([{ key: 'outerDiameter', label: 'Aussendurchmesser Dₐ' }, { key: 'wall', label: 'Wandstärke s' }, { key: 'innerDiameter', label: 'Innendurchmesser Dᵢ' }] as const)
            .map(({ key, label }) => <QuantityField key={key} label={label} value={dimension?.[key]} units={millimetresFirst}
              onValue={(value) => onChange({ ...pipe, dimension: { ...dimension, [key]: value } })} />)}
          {overridden && <Button variant="secondary" onClick={() => onChange({ ...pipe, dimension: { recordId: dimension?.recordId } })}>Tabellenwerte wiederherstellen</Button>}
          {record && <a href={rffReference.url + '#page=' + record.page} target="_blank" rel="noreferrer">rff Grundlagenkatalog, S. {record.page}</a>}
        </div>
      </details>
    </>}
  </div>;
}

export function PipeRoughnessField({ pipe, onChange }: PipeFieldProps) {
  const reference = pipeRoughnessRecord(pipe);
  const value = effectivePipeRoughness(pipe);
  return <div className="pump-reference-fields">
    <SelectField label="Rohrrauigkeit k · Material und Zustand" value={reference?.id ?? ''} onChange={(event) => {
      const roughnessId = event.currentTarget.value || undefined;
      onChange({ ...pipe, roughnessId, roughness: roughnessId ? undefined : pipe.roughness });
    }}>
      <option value="">Keine Referenz gewählt</option>
      {pipeRoughnessCatalog.map((entry) => <option key={entry.id} value={entry.id}>{entry.material} · {entry.condition}</option>)}
    </SelectField>
    {reference && <p className="field-description">KSB-Referenzbereich ≈ {formatNumber(reference.minMicrometres)}–{formatNumber(reference.maxMicrometres)} µm
      {pipe.roughness === undefined && <> · <ReferenceValue>k = {formatNumber(reference.defaultMicrometres)} µm</ReferenceValue></>}
    </p>}
    {pipe.roughness !== undefined && Number.isFinite(value) && <p className="field-description">Manuell · k = {formatNumber((value ?? 0) * 1e6)} µm</p>}
  </div>;
}

export function PipeRoughnessOverride({ pipe, onChange }: PipeFieldProps) {
  return <details className="pump-disclosure"><summary>Rohrrauigkeit manuell überschreiben</summary>
    <div className="pump-reference-fields">
      <QuantityField label="Absolute Rohrrauigkeit k" field={'pipe.' + pipe.id + '.roughness'} value={pipe.roughness} units={roughnessUnits}
        description="Hydraulische absolute Rauigkeit k. Ra und Rz sind andere Oberflächenkenngrössen."
        onValue={(roughness) => onChange({ ...pipe, roughness })} />
      {pipe.roughness !== undefined && pipeRoughnessRecord(pipe) && <Button variant="secondary" onClick={() => onChange({ ...pipe, roughness: undefined })}>KSB-Referenzwert wiederherstellen</Button>}
      <a href={ksbSelectingPumps.url + '#page=20'} target="_blank" rel="noreferrer">KSB, S. 20, Tabelle 3</a>
    </div>
  </details>;
}

function materialLabel(material: typeof pipeMaterialCatalog[number]) {
  return [material.number, material.en && 'EN ' + material.en, material.din && 'DIN ' + material.din, material.astm].filter(Boolean).join(' · ');
}

export function PipeMaterialField({ pipe, onChange }: PipeFieldProps) {
  const material = pipeMaterialCatalog.find(({ id }) => id === pipe.materialId);
  return <div className="pump-reference-fields">
    <SelectField label="Werkstoff aus rff-Werkstoffgegenüberstellung" value={material?.id ?? ''} onChange={(event) => {
      const selected = pipeMaterialCatalog.find(({ id }) => id === event.currentTarget.value);
      onChange({ ...pipe, materialId: selected?.id, material: selected ? materialLabel(selected) : pipe.material });
    }}>
      <option value="">Eigene Angabe</option>
      {materialProducts.map((product) => <optgroup key={product} label={product}>
        {pipeMaterialCatalog.filter((entry) => entry.product === product).map((entry) => <option key={entry.id} value={entry.id}>{materialLabel(entry)}</option>)}
      </optgroup>)}
    </SelectField>
    {material ? <p className="field-description">{material.group} · rff S. {material.pages}. Die Gegenüberstellung ist keine Freigabe zur Werkstoffsubstitution.</p> :
      <InputField label="Rohrmaterial" value={pipe.material} onChange={(event) => onChange({ ...pipe, material: event.currentTarget.value })} />}
  </div>;
}
