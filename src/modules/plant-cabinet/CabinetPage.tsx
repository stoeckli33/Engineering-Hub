import { useRef, useState } from 'react';
import { Link } from 'react-router';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { Button } from '../../components/Button';
import { DataTable, WarningBox } from '../../components/ToolContent';
import { ToolPage } from '../../pages/ToolPage';
import { AddPlant } from './AddPlant';
import { Cabinet } from './Cabinet';
import { plantPosition } from './cabinetLighting';
import { CabinetLightOverview } from './CabinetLightOverview';
import { CabinetSettings } from './CabinetSettings';
import { PlantDetails } from './PlantDetails';
import { PlantOverview } from './PlantOverview';
import { plantLight, recordLux, type CabinetData, type Plant, type ShelfId } from './model';
import { conditionLabels, optimizeCabinet, placementOptions } from './placement';
import { checkCabinet, readCabinet, saveCabinet } from './persistence';
import { usePlantCatalog } from './plantCatalogStorage';
import { CABINET_SOURCE, getPlantProfile, LIGHT_GUIDE, SHELF_LABELS } from './profiles';
import { COSMORROW } from './lampLightEstimate';
import './cabinet-page.css';
import './guide-cabinet.css';

interface Feedback { text: string; warning?: boolean }

export function CabinetPage({ tool }: ToolModuleProps) {
  const [data, setData] = useState(readCabinet);
  const [editor, setEditor] = useState<'add' | 'settings'>();
  const [selectedId, setSelectedId] = useState<string>();
  const [feedback, setFeedback] = useState<Feedback>();
  const [preview, setPreview] = useState<ReturnType<typeof optimizeCabinet>>();
  const [undo, setUndo] = useState<Plant[]>();
  const scope = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const selected = data.plants.find(({ id }) => id === selectedId);
  usePlantCatalog();

  function report(text: string) { setFeedback({ text, warning: true }); }

  function commit(candidate: CabinetData, text?: string) {
    let checked: CabinetData;
    try { checked = checkCabinet(candidate); }
    catch (error) { report(error instanceof Error ? error.message : 'Prüfe die Angaben zur Vitrine.'); return false; }

    setData(checked);
    setPreview(undefined);
    try { saveCabinet(checked); setFeedback(text ? { text } : undefined); }
    catch { report('Der Browser konnte die Vitrine lokal nicht speichern. Sichere sie mit dem JSON-Export.'); }
    return true;
  }

  function focusPlant(id: string) {
    window.requestAnimationFrame(() => [...(scope.current?.querySelectorAll<HTMLButtonElement>('[data-plant-id]') ?? [])]
      .find((button) => button.dataset.plantId === id)?.focus({ preventScroll: true }));
  }

  function addPlant(plant: Plant) {
    if (commit({ ...data, plants: [...data.plants, plant] }, `Pflanze platziert · ${SHELF_LABELS[plant.shelf]}`)) {
      setEditor(undefined);
      setSelectedId(plant.id);
      focusPlant(plant.id);
    }
  }

  function movePlant(id: string, shelf: ShelfId, target?: number) {
    const plant = data.plants.find((item) => item.id === id);
    if (!plant) return;
    const origin = plantPosition(data, plant);
    const options = placementOptions(data, plant, shelf, target ?? origin);
    const position = options.find((option) => shelf !== plant.shelf || target === undefined
      || Math.sign(option.plant.position - origin) === Math.sign(target - origin))?.plant;
    if (!position) { report(`${SHELF_LABELS[shelf]} · Kein freier Platz mit passender Höhe in dieser Richtung.`); return; }
    const plants = data.plants.map((item) => item.id === id ? position : item);
    commit({ ...data, plants }, plant.shelf === shelf ? 'Position im Fach gespeichert.' : `Etage gewechselt · ${SHELF_LABELS[shelf]}`);
  }

  function updatePlant(next: Plant) {
    const previous = data.plants.find(({ id }) => id === next.id);
    if (previous && previous.heightCm === undefined && next.heightCm !== undefined) {
      const reading = plantLight(data, previous);
      if (reading.source === 'measured') next = recordLux(data, { ...next, measurements: recordLux(data, previous, undefined).measurements }, reading.lux);
    }
    commit({ ...data, plants: data.plants.map((plant) => plant.id === next.id ? next : plant) });
  }

  function removePlant(id: string) {
    if (commit({ ...data, plants: data.plants.filter((plant) => plant.id !== id) }, 'Exemplar aus der Vitrine entfernt.')) {
      setSelectedId(undefined);
      window.requestAnimationFrame(() => addButton.current?.focus());
    }
  }

  function startOptimization() {
    const proposal = optimizeCabinet(data);
    setFeedback(proposal?.changes.length ? undefined : { text: 'Für die aktuelle Belegung wurde keine besser geeignete Anordnung gefunden.' });
    setPreview(proposal?.changes.length ? proposal : undefined);
  }

  return <ToolPage title={tool.title} description={tool.description} className="plant-cabinet-page">
    <div className="cabinet-stack" ref={scope}>
      <div className="cabinet-scene"><Cabinet data={data} selectedId={selectedId} onSelect={setSelectedId} onMove={movePlant} /></div>
      <div className="cabinet-actions cabinet-toolbar">
        {editor !== 'add' && <Button ref={addButton} onClick={() => setEditor('add')}>+ Pflanze hinzufügen</Button>}
        <Button variant="secondary" disabled={data.plants.length === 0} onClick={startOptimization}>Vitrine optimieren</Button>
        {undo && <Button variant="secondary" onClick={() => {
          const positions = new Map(undo.map((plant) => [plant.id, plant]));
          const plants = data.plants.map((plant) => {
            const previous = positions.get(plant.id);
            return previous ? { ...plant, shelf: previous.shelf, position: previous.position } : plant;
          });
          if (commit({ ...data, plants }, 'Die letzte Optimierung wurde rückgängig gemacht.')) setUndo(undefined);
        }}>Optimierung rückgängig machen</Button>}
      </div>
      {feedback && <div role={feedback.warning ? 'alert' : 'status'}>{feedback.warning ? <WarningBox>{feedback.text}</WarningBox> : <p className="field-description">{feedback.text}</p>}</div>}
      {preview && <section className="tool-section cabinet-stack" aria-label="Optimierungsvorschau">
        <h2 className="tool-section-title">Optimierungsvorschau</h2>
        <DataTable><thead><tr>{['Pflanze', 'Bisherige Etage', 'Vorgeschlagene Etage', 'Bisherige Eignung', 'Neue Eignung', 'Begründung'].map((label) => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{preview.changes.map(({ before, after, old, next, description }) => <tr key={before.id}>
            <th scope="row">{before.name || getPlantProfile(before.species).name}</th><td>{SHELF_LABELS[before.shelf]}</td><td>{SHELF_LABELS[after.shelf]}</td>
            <td>{conditionLabels[old.condition]}</td><td>{conditionLabels[next.condition]}</td><td>{description} {next.reason}</td>
          </tr>)}</tbody>
        </DataTable>
        <div className="cabinet-actions"><Button onClick={() => {
          if (commit({ ...data, plants: preview.plants }, 'Vorschlag übernommen.')) setUndo(data.plants);
        }}>Vorschlag übernehmen</Button><Button variant="secondary" onClick={() => setPreview(undefined)}>Abbrechen</Button></div>
      </section>}
      <PlantOverview data={data} selectedId={selectedId} onSelect={setSelectedId} />
      {selected && <PlantDetails key={selected.id} data={data} plant={selected} onUpdate={updatePlant} onMove={movePlant}
        onRemove={() => removePlant(selected.id)} onClose={() => { setSelectedId(undefined); focusPlant(selected.id); }} />}
      <details className="tool-section cabinet-disclosure" open><summary>Lichtdiagramm aller Pflanzen</summary>
        <CabinetLightOverview data={data} selectedId={selectedId} onSelect={setSelectedId} />
      </details>
      <div className="cabinet-actions">
        <Button variant="secondary" aria-expanded={editor === 'settings'} onClick={() => setEditor(editor === 'settings' ? undefined : 'settings')}>Vitrinen- und Lampeneinstellungen</Button>
        <Link to="/plant-guide/export-import">Export und Import</Link>
      </div>
      {editor === 'settings' && <CabinetSettings data={data} onClose={() => setEditor(undefined)} onSave={(candidate) => {
        if (commit(candidate, 'Vitrineneinstellungen gespeichert.')) setEditor(undefined);
      }} />}
      <details className="tool-section cabinet-disclosure"><summary>Lichtmodell und Quellen</summary>
        <p className="field-description">Für die Cosmorrow COP2065 publiziert der Hersteller einen mittleren PPFD-Wert bei 15 cm Abstand. Weitere Abstände schätzt ein auf die Leuchtenlänge abgestütztes Linienmodell. Glas und mögliche Abschattung sind Näherungen. Eigene Messreihen werden innerhalb ihrer Messpunkte interpoliert.</p>
        <ul><li><a href={COSMORROW.source}>Secret Jardin · Cosmorrow-Datenblatt</a></li><li><a href={LIGHT_GUIDE}>University of Minnesota Extension · Licht für Zimmerpflanzen</a></li>
          <li><a href="https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-238-w.html">Purdue Extension · tägliche Lichtmenge</a></li>
          <li><a href={CABINET_SOURCE}>IKEA · RUDSTA</a></li></ul>
      </details>
    </div>
    {editor === 'add' && <AddPlant data={data} onAdd={addPlant} onClose={() => { setEditor(undefined); window.requestAnimationFrame(() => addButton.current?.focus()); }} />}
  </ToolPage>;
}
