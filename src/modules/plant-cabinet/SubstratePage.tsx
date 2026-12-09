import { useState } from 'react';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { CalculationStatus, CalculationTemplate, CalculationValues } from '../../components/CalculationTemplate';
import { FormulaPanel } from '../../components/FormulaPanel';
import { InputField, InputSection, SelectField } from '../../components/FormFields';
import { DataTable } from '../../components/ToolContent';
import { ToolPage } from '../../pages/ToolPage';
import { usePlantCatalog } from './plantCatalogStorage';
import { getPlantProfile } from './profiles';
import { potShapes, potVolume, substrateMix, substrateSources, wateringSystems, type PotGeometry, type WateringSystem } from './substrate';
import './guide-tools.css';

const fmt = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 2 }).format;
const fields = { widthCm: '', heightCm: '', bottomWidthCm: '', freeboardCm: '', rootBallLitres: '', potCount: '1' };
const initial = { fields, shape: 'frustum' as PotGeometry['shape'], system: 'classic' as WateringSystem, plant: '' };

export function SubstratePage({ tool }: ToolModuleProps) {
  const catalog = usePlantCatalog();
  const [input, setInput] = useState(initial);
  const plantId = input.plant || catalog[0]?.id;
  const profile = plantId ? getPlantProfile(plantId) : undefined;
  const group = profile?.care?.substrateGroup ?? 'standard';
  const entries = input.fields;
  const volume = entries.widthCm.trim() && entries.heightCm.trim() && entries.potCount.trim() ? potVolume({ shape: input.shape,
    widthCm: Number(entries.widthCm), heightCm: Number(entries.heightCm), potCount: Number(entries.potCount), bottomWidthCm: entries.bottomWidthCm ? Number(entries.bottomWidthCm) : undefined,
    freeboardCm: Number(entries.freeboardCm), rootBallLitres: Number(entries.rootBallLitres),
  }) : undefined;
  const result = volume ? substrateMix(group, input.system, volume.totalLitres) : undefined;

  function field(key: keyof typeof fields, label: string, description?: string) {
    return <InputField label={label} type="number" inputMode={key === 'potCount' ? 'numeric' : 'decimal'} min={key === 'potCount' ? 1 : 0}
      step={key === 'potCount' ? 1 : 'any'} description={description} value={entries[key]}
      onChange={({ currentTarget }) => { const { value } = currentTarget; setInput((previous) => ({ ...previous, fields: { ...previous.fields, [key]: value } })); }} />;
  }

  return <ToolPage title={tool.title} description={tool.description} className="guide-tools">
    <CalculationTemplate inputs={<div className="guide-tool-stack">
      {catalog.length > 0 && <SelectField label="Pflanzensorte" value={plantId} onChange={({ currentTarget }) => setInput({ ...input, plant: currentTarget.value })}>
        {catalog.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </SelectField>}
      <SelectField label="Bewässerungssystem" value={input.system} onChange={({ currentTarget }) => setInput({ ...input, system: currentTarget.value as WateringSystem })}>
        {Object.entries(wateringSystems).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </SelectField>
      <InputSection title="Topfmasse" description="Miss die Innenmasse des Pflanztopfs.">
        <SelectField label="Topfform" value={input.shape} onChange={({ currentTarget }) => setInput({ ...input, shape: currentTarget.value as PotGeometry['shape'] })}>
          {Object.entries(potShapes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </SelectField>
        {field('widthCm', input.shape === 'square' ? 'Innenbreite [cm]' : 'Oberer Innendurchmesser [cm]')}
        {field('heightCm', 'Innenhöhe [cm]')}
        {input.shape === 'frustum' && field('bottomWidthCm', 'Unterer Innendurchmesser [cm]', 'Leer lassen, falls du den Topf als Zylinder annähern möchtest.')}
        {field('potCount', 'Anzahl Töpfe')}
      </InputSection>
      <details className="guide-disclosure"><summary>Füllhöhe und Wurzelballen</summary><div className="guide-tool-stack">
        {field('freeboardCm', 'Freier Rand oben [cm]')}
        {field('rootBallLitres', 'Volumen des vorhandenen Wurzelballens je Topf [l]')}
      </div></details>
    </div>}
      formulas={<FormulaPanel title="Volumen und Mischung" groups={[
        input.shape === 'square' ? { id: 'box', title: 'Quadratischer Topf', equations: ['V_Füllung = b²·h'], variables: [['b', 'Innenbreite', 'cm'], ['h', 'Füllhöhe', 'cm']] }
          : input.shape === 'cylinder' || !entries.bottomWidthCm ? { id: 'cylinder', title: 'Zylindrischer Topf', equations: ['V_Füllung = π·d²·h / 4'],
            variables: [['d', 'Innendurchmesser', 'cm'], ['h', 'Füllhöhe', 'cm']] }
            : { id: 'frustum', title: 'Konischer Topf', equations: ['V_Füllung = π·h·(d_u² + d_u·d_F + d_F²) / 12'],
              variables: [['dᵤ', 'Unterer Innendurchmesser', 'cm'], ['dꜰ', 'Durchmesser an der Füllgrenze', 'cm'], ['h', 'Füllhöhe', 'cm']],
              note: 'Der Durchmesser an der Füllgrenze folgt aus der geraden Topfwand.' },
        { id: 'parts', title: 'Benötigte Menge', equations: ['V_gesamt = (V_Füllung / 1000 − V_Wurzel)·N', 'V_Anteil = V_gesamt·p / 100'],
          variables: [['N', 'Anzahl Töpfe', '–'], ['Vᴡ', 'Vorhandener Wurzelballen pro Topf', 'l'], ['p', 'Mischungsanteil', '%']] },
      ]} compact />}
      onReset={() => setInput(initial)}
      results={volume && result ? <div className="guide-tool-stack">
        <CalculationValues format={fmt} values={[{ label: 'Substrat je Topf', value: volume.litresPerPot, unit: 'l' },
          { label: 'Substrat gesamt', value: volume.totalLitres, unit: 'l', primary: true }]} />
        <div className="guide-mix-chart" role="img" aria-label={result.components.map(({ label, percent }) => `${label} ${percent} %`).join(', ')}>
          {result.components.map(({ id, color, percent }) => <span key={id} style={{ flexGrow: percent, background: color }} />)}
        </div>
        <DataTable caption="Vorgeschlagene Substratmischung">
          <thead><tr><th scope="col">Bestandteil</th><th scope="col">Anteil</th><th scope="col">Menge [l]</th><th scope="col">Funktion</th></tr></thead>
          <tbody>{result.components.map(({ id, label, percent, litres, color, role }) => <tr key={id}>
            <th scope="row"><span className="guide-colour-dot" style={{ background: color }} />{label}</th><td>{percent} %</td><td>{fmt(litres)}</td><td>{role}</td>
          </tr>)}</tbody>
          <tfoot><tr><th scope="row">Gesamt</th><td>100 %</td><td>{fmt(volume.totalLitres)}</td><td /></tr></tfoot>
        </DataTable>
        <p>{result.note}</p>
        {result.guidance && <CalculationStatus state="invalid">{result.guidance}</CalculationStatus>}
        <p className="field-description">Die Anteile sind Richtwerte. Körnung, Topfgrösse und Standort beeinflussen den tatsächlichen Wasserhaushalt.</p>
      </div> : undefined}
      status={volume ? undefined : <CalculationStatus state={entries.widthCm && entries.heightCm ? 'invalid' : 'pending'}>
        {entries.widthCm && entries.heightCm ? 'Prüfe Topfmasse, Anzahl, freien Rand und Wurzelballen.' : 'Gib die Innenmasse deines Topfs ein.'}
      </CalculationStatus>} />
    <details className="guide-disclosure"><summary>Quellen</summary><ul className="guide-evidence">
      {substrateSources.map(({ label, url }) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>)}
    </ul></details>
  </ToolPage>;
}
