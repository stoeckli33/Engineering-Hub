import { useState } from 'react';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { InputSection, SelectField } from '../../components/FormFields';
import { ToolPage } from '../../pages/ToolPage';
import { plantLight } from './model';
import { readCabinet } from './persistence';
import { usePlantCatalog } from './plantCatalogStorage';
import { assessPlantHealth, symptoms, type PlantSymptom } from './plantHealth';
import { getPlantProfile, SHELF_LABELS } from './profiles';
import './guide-tools.css';

const urgencyLabels = { high: 'Heute prüfen', normal: 'Bald prüfen', low: 'Bei der nächsten Kontrolle' };
const airflowLabels = { low: 'Gering', moderate: 'Mittel', high: 'Stark' };
const lightSources = { model: 'Lichtwerte aus dem Schätzmodell der Vitrine.', calibration: 'Lichtwerte aus der PPFD-Messreihe.', 'lux-conversion': 'PPFD aus Lux umgerechnet.' };
const measurements = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 1 });
function measurement(value: number | undefined, unit: string) {
  return value !== undefined && Number.isFinite(value) ? `${measurements.format(value)} ${unit}` : 'Keine Angabe';
}

export function PlantHealthPage({ tool }: ToolModuleProps) {
  usePlantCatalog();
  const [{ plants, ...settings }] = useState(readCabinet);
  const [plantId, selectPlant] = useState(plants[0]?.id ?? '');
  const [selected, setSelected] = useState<PlantSymptom[]>([]);
  const plant = plants.find(({ id }) => plantId === id);
  const profile = plant ? getPlantProfile(plant.species) : undefined;
  const shelf = plant ? settings.shelves[plant.shelf] : undefined;
  const light = plant ? plantLight({ ...settings, plants }, plant) : undefined;
  const assessments = assessPlantHealth(selected, {
    ppfd: light?.ppfd, ppfdRange: profile?.lightRequirements?.ppfd,
    dli: light?.dli, dliRange: profile?.lightRequirements?.dli,
    temperatureC: shelf?.temperatureC, temperatureRangeC: profile?.climate?.temperatureC,
    humidityPercent: shelf?.humidityPercent, humidityRangePercent: profile?.climate?.humidityPercent, airflow: shelf?.airflow,
  });

  return <ToolPage title={tool.title} description={tool.description} className="guide-tools" slots={{
    inputs: plant ? <div className="guide-tool-stack">
      <SelectField label="Pflanze aus deiner Vitrine" value={plantId} onChange={({ currentTarget }) => { selectPlant(currentTarget.value); setSelected([]); }}>
        {plants.map((item) => <option key={item.id} value={item.id}>{item.name || getPlantProfile(item.species).name} · {SHELF_LABELS[item.shelf]}</option>)}
      </SelectField>
      <dl className="guide-health-context">
        <div><dt>Etage</dt><dd>{SHELF_LABELS[plant.shelf]}</dd></div>
        <div><dt>PPFD</dt><dd>{measurement(light?.ppfd, 'µmol/m²/s')}</dd></div>
        <div><dt>DLI</dt><dd>{measurement(light?.dli, 'mol/m²/Tag')}</dd></div>
        <div><dt>Temperatur</dt><dd>{measurement(shelf?.temperatureC, '°C')}</dd></div>
        <div><dt>Luftfeuchtigkeit</dt><dd>{measurement(shelf?.humidityPercent, '%')}</dd></div>
        <div><dt>Luftbewegung</dt><dd>{shelf?.airflow ? airflowLabels[shelf.airflow] : 'Keine Angabe'}</dd></div>
      </dl>
      {light?.ppfdSource && <p className="field-description">{lightSources[light.ppfdSource]}</p>}
      {profile?.watering && <p className="field-description">Pflegehinweis für {profile.name}. {profile.watering}</p>}
      <InputSection title="Beobachtete Symptome" description="Wähle alles aus, was du an dieser Pflanze beobachtest.">
        <div className="guide-symptoms">
          {(Object.entries(symptoms) as [PlantSymptom, string][]).map(([id, label]) => <label key={id}>
            <input type="checkbox" checked={selected.includes(id)} onChange={(event) => {
              const checked = event.currentTarget.checked;
              setSelected((list) => checked ? [...list, id] : list.filter((item) => item !== id));
            }} />
            <span>{label}</span>
          </label>)}
        </div>
      </InputSection>
    </div> : <p>Füge zuerst eine Pflanze in «Meine Pflanzenvitrine» hinzu.</p>,
    results: plant && <div className="guide-tool-stack">
      <p className="field-description" role="status">{selected.length === 0 ? 'Wähle mindestens ein Symptom aus.' : assessments.length === 1
        ? 'Eine mögliche Ursache.' : `${assessments.length} mögliche Ursachen. Prüfe die plausibelsten zuerst.`}</p>
      {assessments.length > 0 && <ol className="guide-assessments">{assessments.map((result, index) => <li key={result.id}>
        <details className="guide-disclosure" open={index === 0 ? true : undefined}>
          <summary>{result.title} <span data-priority={result.urgency}>{urgencyLabels[result.urgency]}</span></summary>
          <div className="guide-tool-stack">
            <p>{result.explanation}</p>
            {result.evidence.length > 0 && <ul className="guide-evidence">{result.evidence.map((note) => <li key={note}>{note}</li>)}</ul>}
            <dl className="guide-diagnosis-steps"><div><dt>Kontrolle</dt><dd>{result.checks}</dd></div><div><dt>Massnahme</dt><dd>{result.actions}</dd></div></dl>
            <p className="field-description"><a href={result.source.url} target="_blank" rel="noreferrer">{result.source.name}</a></p>
          </div>
        </details>
      </li>)}</ol>}
    </div>,
  }} />;
}
