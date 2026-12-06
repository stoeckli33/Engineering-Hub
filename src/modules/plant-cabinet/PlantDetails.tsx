import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../../components/Button';
import { InputField, InputSection, SelectField } from '../../components/FormFields';
import { ResultCard } from '../../components/ToolContent';
import { parseDecimal } from '../../lib/quantity';
import { numberText } from './lightChartFormat';
import { lightOperatingPoint } from './lightOperatingPoint';
import { SHELF_IDS, lampUnderside, placementCapacity, plantLight, recordLux, type CabinetData, type Plant, type ShelfId } from './model';
import { PlantLightChart } from './PlantLightChart';
import { LAMP_NAME, PROFILES, SHELF_LABELS, STAGE_LABELS } from './profiles';
import './plant-details.css';

const mobileQuery = '(max-width: 48rem)';
const luxLabels = { measured: 'gemessen', estimated: 'geschätzt', provisional: 'grob geschätzt' };

interface PlantDetailsProps {
  data: CabinetData;
  plant: Plant;
  onUpdate: (plant: Plant) => void;
  onMove: (id: string, shelf: ShelfId) => void;
  onClose: () => void;
  onRemove: () => void;
}

function ProfileNumberField({ label, value, description, onValue, validate }: {
  label: string; value: number | undefined; description?: string;
  onValue: (value: number | undefined) => void; validate: (value: number) => string | undefined;
}) {
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();
  const current = value === undefined ? '' : String(value);

  function issue(value: number | undefined) {
    if (value === undefined) return;
    return Number.isFinite(value) ? validate(value) : 'Gib eine gültige Zahl ein.';
  }

  return <InputField label={label} inputMode="decimal" description={description} value={draft ?? current} error={error}
    onChange={(event) => {
      const text = event.currentTarget.value;
      setDraft(text);
      setError(issue(parseDecimal(text)));
    }}
    onBlur={(event) => {
      const text = event.currentTarget.value;
      const parsed = parseDecimal(text);
      const message = issue(parsed);
      setError(message);
      if (message) setDraft(text);
      else {
        setDraft(undefined);
        if (text !== current) onValue(parsed);
      }
    }}
    onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />;
}

export function PlantDetails({ data, plant, onUpdate, onMove, onClose, onRemove }: PlantDetailsProps) {
  const headingId = useId();
  const notesId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [fullScreen, setFullScreen] = useState(() => typeof window !== 'undefined' && window.matchMedia(mobileQuery).matches);
  const profile = PROFILES[plant.species];
  const name = plant.name?.trim() || profile.name;
  const light = plantLight(data, plant);
  const operatingPoint = lightOperatingPoint(data, plant, light);
  const { lux, source } = operatingPoint;

  useEffect(() => {
    const media = window.matchMedia(mobileQuery);
    const update = () => setFullScreen(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    heading.current?.scrollIntoView({ block: 'nearest' });
    heading.current?.focus({ preventScroll: true });
  }, [plant.id]);

  useEffect(() => {
    if (!fullScreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [fullScreen]);

  const update = (change: Partial<Plant>) => onUpdate({ ...plant, ...change });

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
    if (fullScreen && event.key === 'Tab') {
      const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]')];
      const first = controls[0];
      const last = controls.at(-1);
      const focused = document.activeElement;
      if (event.shiftKey && (focused === first || focused === heading.current)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && focused === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  }

  return <aside className="cabinet-plant-details" role={fullScreen ? 'dialog' : undefined} aria-modal={fullScreen || undefined}
    aria-labelledby={headingId} onKeyDown={handleKey}>
    <header className="cabinet-detail-heading">
      <h2 ref={heading} tabIndex={-1} id={headingId}>{name}</h2>
      <Button variant="secondary" className="cabinet-detail-back" onClick={onClose}>Zurück</Button>
    </header>
    <PlantLightChart name={name} light={light} operatingPoint={operatingPoint}
      height={Math.min(lampUnderside(data, plant.shelf), Number.MAX_VALUE)} />
    <div className="cabinet-detail-light">
      <ResultCard label="Blattabstand zur LED oben" value={light.distanceCm === undefined ? 'Offen' : numberText(light.distanceCm)}
        unit={light.distanceCm === undefined ? undefined : 'cm'} />
      <ResultCard label={source ? `Lux am Blatt · ${luxLabels[source]}` : 'Lux am Blatt'}
        value={lux === undefined ? 'Offen' : numberText(lux)} unit={lux === undefined ? undefined : 'Lux'} />
    </div>
    <section className="tool-section cabinet-care" aria-label="Pflege auf einen Blick">
      <h3>Pflege auf einen Blick</h3>
      <p className="field-description"><i>{profile.scientificName}</i> · {plant.variety || profile.difficulty}</p>
      <dl>
        <div><dt>Pflegegrad</dt><dd>{profile.difficulty}</dd></div>
        <div><dt>Licht</dt><dd>{profile.light}</dd></div>
        <div><dt>Giessen</dt><dd>{plant.watering || profile.watering}</dd></div>
        <div><dt>Luftfeuchte</dt><dd>{plant.humidity || profile.humidity}</dd></div>
      </dl>
      <p className="field-description">{profile.tip}</p>
    </section>
    <InputSection title="Profil und Standort">
      <InputField label="Name" value={plant.name ?? ''} maxLength={120} onChange={(event) => update({ name: event.currentTarget.value })} />
      <SelectField label="Pflanzenart" value={plant.species} onChange={(event) => update({ species: event.currentTarget.value as Plant['species'] })}>
        {Object.entries(PROFILES).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}
      </SelectField>
      <InputField label="Sorte" value={plant.variety ?? ''} maxLength={120} onChange={(event) => update({ variety: event.currentTarget.value })} />
      <SelectField label="Entwicklungsstufe" value={plant.stage} onChange={(event) => update({ stage: event.currentTarget.value as Plant['stage'] })}>
        {Object.entries(STAGE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </SelectField>
      <SelectField label="Etage wechseln" value={plant.shelf} onChange={(event) => onMove(plant.id, event.currentTarget.value as ShelfId)}>
        {SHELF_IDS.map((shelf) => {
          const reason = shelf === plant.shelf ? undefined : placementCapacity(data, shelf, plant.heightCm, plant.id).reason;
          return <option key={shelf} value={shelf} disabled={Boolean(reason)}>{SHELF_LABELS[shelf]}{reason && ` · ${reason}`}</option>;
        })}
      </SelectField>
      <ProfileNumberField key={`${plant.id}-height`} label="Höhe inklusive Topf [cm]" value={plant.heightCm}
        validate={(value) => value <= 0 ? 'Die Höhe muss grösser als 0 cm sein.' : placementCapacity(data, plant.shelf, value, plant.id).reason}
        onValue={(heightCm) => update({ heightCm })} />
      <p className="cabinet-detail-lamp field-description">{LAMP_NAME} · Montage oben</p>
      <ProfileNumberField key={`${plant.id}-${plant.shelf}-${plant.heightCm}-lux`} label="Gemessener Luxwert am Blatt" value={light.source === 'measured' ? light.lux : undefined}
        description={plant.measurements.length > 0 && light.source !== 'measured' ? 'Die bisherigen Messwerte sind anderen Positionen zugeordnet.' : undefined}
        validate={(value) => value < 0 ? 'Gib 0 Lux oder mehr ein.' : undefined}
        onValue={(value) => onUpdate(recordLux(data, plant, value))} />
    </InputSection>
    <InputSection title="Pflege und Notizen">
      <InputField label="Bewässerung" value={plant.watering ?? ''} description={profile.watering}
        maxLength={500} onChange={(event) => update({ watering: event.currentTarget.value })} />
      <InputField label="Luftfeuchtigkeit" value={plant.humidity ?? ''} description={profile.humidity}
        maxLength={500} onChange={(event) => update({ humidity: event.currentTarget.value })} />
      <div className="input-field cabinet-plant-notes">
        <label className="field-label" htmlFor={notesId}>Eigene Notizen</label>
        <textarea className="field-control" id={notesId} value={plant.notes ?? ''} rows={4} maxLength={3000}
          onChange={(event) => update({ notes: event.currentTarget.value })} />
      </div>
      <p className="cabinet-detail-source field-description"><a href={profile.source.url} target="_blank" rel="noreferrer">{profile.source.label}</a></p>
    </InputSection>
    <div className="cabinet-stack cabinet-removal">
      {confirmRemoval ? <>
        <p role="status">«{name}» mit Messwerten und Notizen entfernen?</p>
        <div className="cabinet-actions">
          <Button variant="secondary" onClick={onRemove}>Endgültig entfernen</Button>
          <Button variant="secondary" onClick={() => setConfirmRemoval(false)}>Abbrechen</Button>
        </div>
      </> : <div><Button variant="secondary" onClick={() => setConfirmRemoval(true)}>Pflanze entfernen</Button></div>}
    </div>
  </aside>;
}
