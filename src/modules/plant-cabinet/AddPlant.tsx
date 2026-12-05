import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { InputField, SelectField } from '../../components/FormFields';
import { QuantityField } from '../../components/QuantityField';
import { PlantIllustration } from './Cabinet';
import { evaluatePlacement, SPECIES_IDS, STAGES, type CabinetData, type PlantDraft, type ShelfId } from './model';
import { PROFILES, SHELF_LABELS, STAGE_LABELS } from './profiles';

export function AddPlant({ data, onAdd, onClose }: {
  data: CabinetData;
  onAdd: (draft: PlantDraft, shelf: ShelfId) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<PlantDraft>({ species: 'monstera', stage: 'young' });
  const [attempted, setAttempted] = useState(false);
  const invalidHeight = draft.heightCm !== undefined && (!Number.isFinite(draft.heightCm) || draft.heightCm <= 0);
  const placement = evaluatePlacement(data, draft);

  function place(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (!invalidHeight && placement.kind === 'auto' && placement.shelf) onAdd(draft, placement.shelf);
  }

  return <section className="tool-section cabinet-setup" id="cabinet-add" aria-labelledby="cabinet-add-title">
    <h2 className="tool-section-title" id="cabinet-add-title">Pflanze hinzufügen</h2>
    <form className="cabinet-stack" onSubmit={place}>
      <div className="cabinet-add-layout">
        <div className="cabinet-stack">
          <div className="cabinet-fields">
            <SelectField label="Pflanzenart" value={draft.species} onChange={(event) => setDraft({ ...draft, species: event.currentTarget.value as PlantDraft['species'] })}>
              {SPECIES_IDS.map((species) => <option key={species} value={species}>{PROFILES[species].name}</option>)}
            </SelectField>
            <SelectField label="Entwicklungsstufe" value={draft.stage} onChange={(event) => setDraft({ ...draft, stage: event.currentTarget.value as PlantDraft['stage'] })}>
              {STAGES.map((stage) => <option key={stage} value={stage}>{STAGE_LABELS[stage]}</option>)}
            </SelectField>
          </div>
          <details className="cabinet-disclosure"><summary>Name und tatsächliche Höhe ergänzen</summary>
            <div className="cabinet-fields">
              <InputField label="Name" value={draft.name ?? ''} onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })} />
              <QuantityField label="Höhe inklusive Topf" value={draft.heightCm} units={[{ label: 'cm', factor: 1 }]}
                onValue={(heightCm) => setDraft({ ...draft, heightCm })} />
            </div>
          </details>
          {invalidHeight && <p className="field-error" role="status">Die Höhe muss grösser als 0 cm sein.</p>}
        </div>
        <figure className="cabinet-add-preview" aria-label="Pflanzenvorschau">
          <PlantIllustration species={draft.species} stage={draft.stage} />
        </figure>
      </div>
      {attempted && !invalidHeight && placement.kind !== 'auto' && <div className="cabinet-stack" aria-live="polite">
        <p>{placement.kind === 'manual' ? 'Für die automatische Platzierung fehlen Angaben. Wähle eine freie Etage.' : 'Keine Etage ist für diese Pflanze geeignet.'}</p>
        <ul className="cabinet-placement-list">
          {placement.options.map(({ shelf, status, reason }) => <li key={shelf}>
            <Button variant="secondary" disabled={status === 'unfit'} onClick={() => onAdd(draft, shelf)}>{SHELF_LABELS[shelf]} wählen</Button>
            <span className="field-description">{reason}</span>
          </li>)}
        </ul>
      </div>}
      <div className="cabinet-actions">
        <Button type="submit">Pflanze platzieren</Button>
        <Button variant="secondary" onClick={onClose}>Abbrechen</Button>
      </div>
    </form>
  </section>;
}
