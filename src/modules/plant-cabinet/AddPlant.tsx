import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { InputField } from '../../components/FormFields';
import { QuantityField } from '../../components/QuantityField';
import { PlantIllustration } from './Cabinet';
import { type CabinetData, type Plant, type PlantDraft } from './model';
import { conditionLabels, placementOptions } from './placement';
import { CatalogLookup } from './PlantDatabasePage';
import { getPlantProfile, searchPlantProfiles, SHELF_LABELS } from './profiles';

export function AddPlant({ data, onAdd, onClose }: {
  data: CabinetData;
  onAdd: (draft: Plant) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const title = useId();
  const [query, setQuery] = useState('');
  const [species, setSpecies] = useState<string>();
  const [name, setName] = useState('');
  const [height, setHeight] = useState<number>();
  const [attempted, setAttempted] = useState(false);
  const [alternative, setAlternative] = useState(false);
  const results = searchPlantProfiles(query).slice(0, 10);
  const profile = species ? getPlantProfile(species) : undefined;
  const draft: PlantDraft | undefined = species && height !== undefined && Number.isFinite(height) && height > 0
    ? { species, name: name.trim() || undefined, heightCm: height, stage: height < 20 ? 'young' : height < 36 ? 'growing' : 'mature' } : undefined;
  const options = draft ? placementOptions(data, { ...draft, id: '', shelf: 'top', measurements: [] }) : [];
  const best = options.find(({ assessment }) => assessment.condition !== 'critical');
  const selected = best ?? options[0];

  useEffect(() => {
    const panel = dialog.current;
    if (panel && !panel.open) panel.showModal();
    field.current?.focus();
  }, []);

  function pick(id: string) { setSpecies(id); setAttempted(false); setAlternative(false); }

  return <dialog ref={dialog} className="cabinet-add-sheet" id="cabinet-add" aria-labelledby={title}
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="cabinet-sheet-heading">
      <h2 className="tool-section-title" id={title}>Pflanze hinzufügen</h2>
      <Button variant="secondary" aria-label="Fenster schliessen" onClick={onClose}>×</Button>
    </div>
    <form className="cabinet-stack" onSubmit={(event) => {
      event.preventDefault();
      setAttempted(true);
      if (!selected || (!best && !alternative)) return;
      onAdd({ ...selected.plant, id: globalThis.crypto?.randomUUID?.() ?? `plant-${Date.now()}-${Math.random().toString(36).slice(2)}` });
    }}>
      <InputField ref={field} type="search" label="Pflanzennamen suchen" value={query} onChange={(event) => {
        setQuery(event.currentTarget.value); setSpecies(undefined); setAttempted(false);
      }} />
      {results.length > 0 && <ul className="cabinet-pick-list" role="list" aria-label="Suchvorschläge">
        {results.map((item) => <li key={item.id}><Button variant="secondary" aria-pressed={item.id === species} onClick={() => pick(item.id)}>
          {item.name}<small>{item.scientificName}</small>
        </Button></li>)}
      </ul>}
      {profile && <div className="cabinet-add-layout">
        <div className="cabinet-stack">
          <div><strong>{profile.name}</strong><p className="field-description">{profile.light} {profile.humidity}</p></div>
          <QuantityField label="Pflanzenhöhe ab Fachboden inklusive Topf" value={height} units={[{ label: 'cm', factor: 1 }]}
            onValue={(value) => { setHeight(value); setAlternative(false); }} />
          <InputField label="Individuelle Bezeichnung (optional)" value={name} onChange={(event) => setName(event.currentTarget.value)} />
        </div>
        <figure className="cabinet-add-preview" aria-label="Pflanzenvorschau"><PlantIllustration species={profile.id} stage={draft?.stage ?? 'young'} /></figure>
      </div>}
      {draft && selected && <p className="field-description" role="status">Vorschlag · {SHELF_LABELS[selected.plant.shelf]} · {conditionLabels[selected.assessment.condition]}. {selected.assessment.reason}</p>}
      {attempted && (!draft || !selected || !best) && <p className="field-error" role="alert">
        {!draft ? 'Wähle eine Pflanze und gib eine Höhe über 0 cm ein.' : !selected ? 'Keine Etage bietet genügend Höhe und freie Stellfläche.' : 'Die beste freie Position wurde als kritisch bewertet. Prüfe die Bedingungen vor dem Platzieren.'}
      </p>}
      {draft && selected && !best && <label className="cabinet-check"><input type="checkbox" checked={alternative}
        onChange={(event) => setAlternative(event.currentTarget.checked)} /> Vorgeschlagene Position bewusst verwenden</label>}
      <div className="cabinet-actions">
        <Button type="submit">Hinzufügen</Button>
        <Button variant="secondary" onClick={onClose}>Abbrechen</Button>
      </div>
    </form>
    {query.trim() && results.length === 0 && !profile && <CatalogLookup query={query} onSaved={pick} />}
  </dialog>;
}
