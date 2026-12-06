import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { Button } from '../../components/Button';
import { InputField } from '../../components/FormFields';
import { WarningBox } from '../../components/ToolContent';
import { ToolPage } from '../../pages/ToolPage';
import { AddPlant } from './AddPlant';
import { Cabinet } from './Cabinet';
import { CabinetLightOverview } from './CabinetLightOverview';
import { CabinetSettings } from './CabinetSettings';
import { PlantDetails } from './PlantDetails';
import { placementIssue, plantLight, recordLux, type CabinetData, type Plant, type PlantDraft, type ShelfId } from './model';
import { checkCabinet, parseCabinet, readCabinet, saveCabinet } from './persistence';
import { CABINET_SOURCE, LAMP_SOURCE, LIGHT_GUIDE, LOW_LIGHT_GUIDE, PROFILES, SHELF_LABELS } from './profiles';
import './cabinet-page.css';

interface Feedback { text: string; warning?: boolean }

export function CabinetPage({ tool }: ToolModuleProps) {
  const [data, setData] = useState(readCabinet);
  const [editor, setEditor] = useState<'add' | 'settings'>();
  const [selectedId, setSelectedId] = useState<string>();
  const [feedback, setFeedback] = useState<Feedback>();
  const [pendingImport, setPendingImport] = useState<CabinetData>();
  const [mobile, setMobile] = useState(false);
  const scope = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const feedbackRegion = useRef<HTMLDivElement>(null);
  const importRequest = useRef(0);
  const selected = data.plants.find(({ id }) => id === selectedId);
  const modalOpen = Boolean(mobile && selected);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 48rem)');
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  function showWarning(text: string) {
    setFeedback({ text, warning: true });
    window.requestAnimationFrame(() => feedbackRegion.current?.focus());
  }

  function commit(candidate: CabinetData, text?: string) {
    let checked: CabinetData;
    try {
      checked = checkCabinet(candidate);
    } catch (error) {
      showWarning(error instanceof Error ? error.message : 'Prüfe die Angaben zur Vitrine.');
      return false;
    }

    setData(checked);
    try {
      saveCabinet(checked);
      setFeedback(text ? { text } : undefined);
    } catch {
      showWarning('Der Browser konnte die Vitrine lokal nicht speichern. Sichere sie mit dem JSON-Export.');
    }
    return true;
  }

  function openEditor(next: typeof editor) {
    setEditor(editor === next ? undefined : next);
    setSelectedId(undefined);
    setFeedback(undefined);
  }

  function focusPlant(id: string, scroll = false) {
    window.requestAnimationFrame(() => {
      const buttons = scope.current?.querySelectorAll<HTMLButtonElement>('[data-plant-id]');
      if (buttons) [...buttons].find((button) => button.dataset.plantId === id)?.focus({ preventScroll: !scroll });
    });
  }

  function addPlant(draft: PlantDraft, shelf: ShelfId) {
    const id = globalThis.crypto?.randomUUID?.() ?? `plant-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const plant: Plant = { ...draft, id, shelf, name: draft.name?.trim() || undefined, measurements: [] };
    if (commit({ ...data, plants: [...data.plants, plant] }, `Pflanze platziert · ${SHELF_LABELS[shelf]}`)) {
      setEditor(undefined);
      focusPlant(id, true);
    }
  }

  function movePlant(id: string, shelf: ShelfId, beforeId?: string) {
    const plant = data.plants.find((item) => item.id === id);
    if (!plant) return;
    const reason = placementIssue(data, shelf, plant.heightCm);
    if (reason) {
      showWarning(`${SHELF_LABELS[shelf]} · ${reason}`);
      return;
    }
    const plants = data.plants.filter((item) => item.id !== id);
    const before = plants.findIndex((item) => item.id === beforeId && item.shelf === shelf);
    plants.splice(before < 0 ? plants.length : before, 0, { ...plant, shelf });
    commit({ ...data, plants }, plant.shelf === shelf ? 'Reihenfolge gespeichert.' : `Etage gewechselt · ${SHELF_LABELS[shelf]}`);
  }

  function updatePlant(next: Plant) {
    const previous = data.plants.find(({ id }) => id === next.id);
    if (previous && previous.heightCm === undefined && next.heightCm !== undefined) {
      const reading = plantLight(data, previous);
      if (reading.source === 'measured') {
        const { measurements } = recordLux(data, previous, undefined);
        next = recordLux(data, { ...next, measurements }, reading.lux);
      }
    }
    commit({ ...data, plants: data.plants.map((plant) => plant.id === next.id ? next : plant) });
  }

  function removePlant(id: string) {
    if (commit({ ...data, plants: data.plants.filter((plant) => plant.id !== id) }, 'Pflanze aus der Vitrine entfernt.')) {
      setSelectedId(undefined);
      window.requestAnimationFrame(() => addButton.current?.focus());
    }
  }

  function exportBackup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const download = document.createElement('a');
    download.href = url;
    download.download = 'meine-vitrine.json';
    download.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function prepareImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    const request = ++importRequest.current;
    setPendingImport(undefined);
    try {
      const candidate = parseCabinet(await file.text());
      if (request === importRequest.current) {
        setPendingImport(candidate);
        setFeedback(undefined);
      }
    } catch (error) {
      if (request === importRequest.current) showWarning(error instanceof Error ? error.message : 'Die Datei konnte nicht gelesen werden.');
    }
  }

  return <ToolPage title={tool.title} description={tool.description} className="plant-cabinet-page">
    <div className="cabinet-stack" inert={modalOpen}>
      <div className="cabinet-actions">
        <Button ref={addButton} aria-expanded={editor === 'add'} aria-controls="cabinet-add" onClick={() => openEditor('add')}>+ Pflanze hinzufügen</Button>
        <Button variant="secondary" aria-expanded={editor === 'settings'} aria-controls="cabinet-settings" onClick={() => openEditor('settings')}>Vitrine einrichten</Button>
      </div>
      {editor === 'add' && <AddPlant data={data} onAdd={addPlant} onClose={() => setEditor(undefined)} />}
      {editor === 'settings' && <CabinetSettings data={data} onClose={() => setEditor(undefined)} onSave={(candidate) => {
        if (commit(candidate, 'Vitrineneinstellungen gespeichert.')) setEditor(undefined);
      }} />}
      {feedback && <div className="cabinet-feedback" ref={feedbackRegion} tabIndex={-1} role={feedback.warning ? 'alert' : 'status'}>
        {feedback.warning ? <WarningBox>{feedback.text}</WarningBox> : <p className="field-description">{feedback.text}</p>}
      </div>}
    </div>
    <div className="cabinet-layout" data-selected={Boolean(selected)}>
      <div className="cabinet-scene" ref={scope} inert={modalOpen}>
        <Cabinet data={data} selectedId={selectedId} onSelect={(id) => { setSelectedId(id); setEditor(undefined); }} onMove={movePlant} />
      </div>
      {selected && <PlantDetails key={selected.id} data={data} plant={selected} onUpdate={updatePlant} onMove={movePlant} onRemove={() => removePlant(selected.id)}
        onClose={() => { setSelectedId(undefined); focusPlant(selected.id); }} />}
      {!selected && <CabinetLightOverview data={data} />}
    </div>
    <div className="cabinet-footer" inert={modalOpen}>
      <details className="tool-section cabinet-disclosure" open>
        <summary>Sicherung und Gerätewechsel</summary>
        <div className="cabinet-stack">
          <p className="field-description">Die Vitrine wird auf diesem Gerät im Browser gespeichert.</p>
          <div className="cabinet-actions">
            <Button variant="secondary" onClick={exportBackup}>JSON exportieren</Button>
            <InputField type="file" label="JSON importieren" accept=".json,application/json" onChange={prepareImport} />
          </div>
          {pendingImport && <WarningBox title="Vitrine ersetzen?">
            <div className="cabinet-stack">
              <p>Die Datei ist gültig und enthält {pendingImport.plants.length} Pflanzen. Beim Import werden die aktuelle Vitrine und ihre Messwerte ersetzt.</p>
              <div className="cabinet-actions">
                <Button onClick={() => {
                  if (commit(pendingImport, 'Vitrine aus der Sicherung übernommen.')) {
                    setPendingImport(undefined);
                    setSelectedId(undefined);
                    setEditor(undefined);
                  }
                }}>Sicherung übernehmen</Button>
                <Button variant="secondary" onClick={() => setPendingImport(undefined)}>Abbrechen</Button>
              </div>
            </div>
          </WarningBox>}
        </div>
      </details>
      <details className="tool-section cabinet-disclosure">
        <summary>Quellen zur Beleuchtung</summary>
        <div className="cabinet-stack field-description">
          <p>Die Luxbänder sind gerundete Richtwerte aus allgemeinen Lichtkategorien für Zimmerpflanzen. Beleuchtungsdauer und Sorte beeinflussen den Lichtbedarf.</p>
          <ul>
            <li><a href={LIGHT_GUIDE}>University of Minnesota Extension · Licht für Zimmerpflanzen</a></li>
            <li><a href={LOW_LIGHT_GUIDE}>University of Florida Extension · Lichtkategorien</a></li>
            <li><a href={LAMP_SOURCE}>Secret Jardin · Cosmorrow-Datenblatt</a></li>
            <li><a href={CABINET_SOURCE}>IKEA · RUDSTA 80 × 37 × 120 cm</a></li>
            {[...new Map(Object.values(PROFILES).map(({ source }) => [source.url, source])).values()].map((source) => <li key={source.url}><a href={source.url}>{source.label}</a></li>)}
          </ul>
          <p>Die Herstellerdaten zeigen PPFD für definierte Testanordnungen. Für Luxschätzungen werden Messpunkte aus der eigenen Vitrine verwendet.</p>
        </div>
      </details>
    </div>
  </ToolPage>;
}
