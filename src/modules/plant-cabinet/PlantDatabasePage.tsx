import { useEffect, useRef, useState } from 'react';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { Button } from '../../components/Button';
import { InputField } from '../../components/FormFields';
import { ToolPage } from '../../pages/ToolPage';
import { numberText } from './lightChartFormat';
import { mergeImportedPlantRecords, parsePlantCatalogRecords, usePlantCatalog } from './plantCatalogStorage';
import { DATA_QUALITY, PLANT_CATALOG_VERSION, SOURCE_KIND, type PlantCatalogRecord, type PlantSource } from './plantCatalogTypes';
import { searchPlantOnline } from './plantOnlineProviders';
import { getPlantProfile, searchPlantProfiles, type PlantProfile } from './profiles';
import './plant-catalog.css';

function range(values: readonly number[], unit: string) {
  return `${numberText(values[0])}–${numberText(values[values.length - 1])} ${unit}`;
}

function Sources({ sources }: { sources: readonly PlantSource[] }) {
  return <ul className="plant-catalog-sources">{sources.map(({ label, url, kind, license }) => <li key={url + label}>
    <a href={url} target="_blank" rel="noreferrer">{label}</a><small>{SOURCE_KIND[kind]}{license ? ` · ${license}` : ''}</small>
  </li>)}</ul>;
}

export function PlantProfileFacts({ profile, compact = false }: { profile: PlantProfile; compact?: boolean }) {
  const { lightRequirements: light, climate, care } = profile;
  const scientific = profile.scientificName || profile.genus || 'Botanische Zuordnung offen';
  const values = [
    ['Panaschierung', profile.variegation], ['Wuchs', [profile.growthForm, profile.growth].filter(Boolean).join(' · ')],
    ['Vitrine', profile.cabinetFit], ['Rankhilfe', profile.climbingSupport === undefined ? undefined : profile.climbingSupport ? 'Geeignet' : 'Nicht erforderlich'],
    ['Licht', profile.light === 'Keine geprüfte Angabe.' ? undefined : profile.light],
    ['PPFD', light?.ppfd ? `${range(light.ppfd, 'µmol/m²/s')} · Ziel ${numberText(light.ppfd[1])} µmol/m²/s · ${DATA_QUALITY[light.quality].toLowerCase()}` : undefined],
    ['DLI', light?.dli ? `${range(light.dli, 'mol/m²/Tag')} · ${DATA_QUALITY[light.quality].toLowerCase()}` : undefined],
    ['Lichtdauer', light?.hours ? `${range(light.hours, 'h/Tag')} · ${DATA_QUALITY[light.quality].toLowerCase()}` : undefined],
    ['Lichtempfindlichkeit', light?.sensitivity],
    ['Temperatur', climate?.temperatureC ? `${range(climate.temperatureC, '°C')} · Ziel ${numberText(climate.temperatureC[1])} °C · ${DATA_QUALITY[climate.quality].toLowerCase()}` : undefined],
    ['Luftfeuchte', climate?.humidityPercent ? `${range(climate.humidityPercent, '%')} · Ziel ${numberText(climate.humidityPercent[1])} % · ${DATA_QUALITY[climate.quality].toLowerCase()}` : profile.humidity === 'Keine geprüfte Angabe.' ? undefined : profile.humidity],
    ['Luftzirkulation', climate?.circulation], ['Giessen', profile.watering === 'Keine geprüfte Angabe.' ? undefined : profile.watering],
    ['Substratfeuchte', care?.drying], ['Selbstbewässerung', care?.selfWatering], ['Substrat', care?.substrate], ['Drainage', care?.drainage],
    ['Düngen', care?.fertilising], ['Umtopfen', care?.repotting], ['Typische Schädlinge', care?.pests?.join(', ')],
    ['Pflegefehler', care?.mistakes?.join(', ')], ['Giftigkeit', care?.toxicity],
  ].filter((row): row is [string, string] => Boolean(row[1]));
  const main = compact ? values.filter(([label]) => ['Licht', 'PPFD', 'Giessen', 'Vitrine'].includes(label)) : values;

  return <div className="plant-profile-facts">
    <p className="field-description"><i>{scientific}</i>{profile.cultivar ? ` · ${profile.cultivar}` : ''}</p>
    {profile.identification && <p className="field-description">{profile.identification}</p>}
    {main.length > 0 && <dl>{main.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
    {main.length === 0 && <p className="field-description">Pflege- und Vitrinenwerte sind noch unbekannt.</p>}
    {!compact && profile.tip && <p>{profile.tip}</p>}
    <details className="plant-catalog-disclosure">
      <summary>Datenqualität und Quellen</summary>
      <dl>
        <div><dt>Botanische Zuordnung</dt><dd>{DATA_QUALITY[profile.quality]}</dd></div>
        <div><dt>Lichtwerte</dt><dd>{DATA_QUALITY[light?.quality ?? 'unknown']}{light?.origin ? ` · ${light.origin}` : ''}</dd></div>
        <div><dt>Klimawerte</dt><dd>{DATA_QUALITY[climate?.quality ?? 'unknown']}{climate?.origin ? ` · ${climate.origin}` : ''}</dd></div>
        <div><dt>Pflegewerte</dt><dd>{DATA_QUALITY[care?.quality ?? 'unknown']}</dd></div>
        {profile.aliases?.length ? <div><dt>Suchnamen</dt><dd>{profile.aliases.join(', ')}</dd></div> : null}
        <div><dt>Stand</dt><dd>Datenbankversion {profile.version}{profile.researchedAt ? ` · recherchiert am ${profile.researchedAt.split('-').reverse().join('.')}` : ''}</dd></div>
      </dl>
      <Sources sources={profile.sources} />
    </details>
  </div>;
}

type LookupState = { query: string; records?: readonly PlantCatalogRecord[]; error?: string; loading?: boolean };

export function CatalogLookup({ query, onSaved }: { query: string; onSaved?: (id: string) => void }) {
  const [state, setState] = useState<LookupState>();
  const [choice, setChoice] = useState<PlantCatalogRecord>();
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const activeRequest = useRef<AbortController>(null);
  const current = state?.query === query ? state : undefined;
  const canSearch = query.trim().length >= 3 && query.trim().length <= 120;

  useEffect(() => () => activeRequest.current?.abort(), []);
  async function lookup() {
    activeRequest.current?.abort();
    const request = new AbortController();
    activeRequest.current = request;
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; request.abort(); }, 10_000);
    setChoice(undefined);
    setState({ query, loading: true });
    try {
      const records = await searchPlantOnline(query, request.signal);
      if (!request.signal.aborted) setState({ query, records });
    } catch (error) {
      if (!request.signal.aborted || timedOut) setState({ query, error: timedOut ? 'Die Online-Quelle hat nicht rechtzeitig geantwortet.'
        : error instanceof Error ? error.message : 'Online-Suche fehlgeschlagen.' });
    } finally { clearTimeout(timeout); }
  }

  async function save(records: readonly PlantCatalogRecord[]) {
    if (!records.length || saving) return;
    setSaving(true);
    setProblem('');
    setNotice('');
    try {
      await mergeImportedPlantRecords(records);
      setNotice(records.length === 1 ? `${records[0].name} ist in der lokalen Datenbank verfügbar.` : `${records.length} Pflanzendatensätze sind in der lokalen Datenbank verfügbar.`);
      setChoice(undefined);
      onSaved?.(records[0].id);
    } catch { setProblem('Die Pflanzendaten konnten nicht dauerhaft gespeichert werden. Prüfe, ob der Browser lokalen Speicher erlaubt.'); }
    finally { setSaving(false); }
  }

  return <div className="plant-catalog-lookup">
    <Button variant="secondary" onClick={() => { void lookup(); }} disabled={!canSearch || current?.loading}>Botanischen Namen online suchen</Button>
    <p className="field-description">GBIF liefert botanische Namen mit Quellenbeleg. Pflegeangaben für neue Arten und genaue Handelslinien brauchen eigene Nachweise.</p>
    {current?.loading && <p role="status">GBIF wird abgefragt …</p>}
    {current?.error && <p role="alert" className="field-error">{current.error}</p>}
    {current?.records?.length === 0 && <p role="status">Keine neue passende Art gefunden. Versuche den botanischen Namen oder verwende den lokalen Import.</p>}
    {current?.records && current.records.length > 0 && <ul className="plant-catalog-matches">{current.records.map((record) => <li key={record.id}>
      <Button variant="secondary" aria-pressed={choice?.id === record.id} onClick={() => setChoice(record)}>{record.name}</Button>
    </li>)}</ul>}
    {choice && current?.records?.some(({ id }) => id === choice.id) && <div className="plant-catalog-preview">
      <h3>{choice.name}</h3>
      <p className="field-description">{choice.identification} · Zuordnung {DATA_QUALITY[choice.quality].toLowerCase()}</p>
      <Sources sources={choice.sources} />
      <Button onClick={() => { void save([choice]); }} disabled={saving}>Datensatz lokal speichern</Button>
    </div>}
    <details className="plant-catalog-disclosure">
      <summary>Pflanzendatensätze lokal importieren</summary>
      <p className="field-description">JSON mit einer Liste eigener Datensätze. Verwende pro Eintrag eine eindeutige Kennung ab «catalog-», eine Bezeichnung, die Datenversion und Quellen. Exportierbare Datensätze benötigen eine passende Weitergabeberechtigung.</p>
      <InputField label="Pflanzendatensätze aus JSON" type="file" accept=".json,application/json" disabled={saving} onChange={(event) => {
        const field = event.currentTarget;
        const file = field.files?.[0];
        field.value = '';
        if (!file) return;
        setNotice('');
        setProblem('');
        void (async () => {
          try {
            if (file.size > 5_000_000) throw new Error();
            const value: unknown = JSON.parse(await file.text());
            const list = typeof value === 'object' && value && 'version' in value && 'records' in value && value.version === PLANT_CATALOG_VERSION ? value.records : value;
            const records = parsePlantCatalogRecords(list);
            if (!records?.length) throw new Error();
            await save(records);
          } catch { setProblem('Die Datei enthält keine gültige Liste von Pflanzendatensätzen.'); }
        })();
      }} />
      <details className="plant-catalog-disclosure"><summary>Kleines JSON-Beispiel</summary>
        <pre>{JSON.stringify([{ id: 'catalog-eigene-pflanze', name: 'Eigene Pflanze', quality: 'unknown', sources: [], version: PLANT_CATALOG_VERSION }], null, 2)}</pre>
      </details>
    </details>
    {problem && <p role="alert" className="field-error">{problem}</p>}
    {notice && <p role="status" className="calculation-status" data-state="valid">{notice}</p>}
  </div>;
}

export function PlantDatabasePage({ tool }: ToolModuleProps) {
  const catalog = usePlantCatalog();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const matches = searchPlantProfiles(query, catalog);
  const selected = selectedId ? getPlantProfile(selectedId) : undefined;

  return <ToolPage title={tool.title} description={tool.description} className="plant-catalog-page">
    <section className="tool-section plant-catalog-layout" aria-label="Pflanzen finden">
      <div className="plant-catalog-search">
        <InputField label="Botanischer Name, Handelsname oder Synonym" type="search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
        <p className="field-description" role="status">{matches.length} {matches.length === 1 ? 'Pflanze' : 'Pflanzen'} gefunden</p>
        <ul className="plant-catalog-matches" aria-label="Gefundene Pflanzen">{matches.map((profile) => <li key={profile.id}>
          <Button variant="secondary" aria-pressed={selected?.id === profile.id} onClick={() => setSelectedId(profile.id)}>{profile.name}</Button>
        </li>)}</ul>
      </div>
      {selected && <section className="plant-catalog-preview" aria-label="Ausgewählte Pflanze">
        <h2 className="tool-section-title">{selected.name}</h2>
        <PlantProfileFacts profile={selected} />
      </section>}
      <CatalogLookup query={query} onSaved={setSelectedId} />
    </section>
  </ToolPage>;
}
