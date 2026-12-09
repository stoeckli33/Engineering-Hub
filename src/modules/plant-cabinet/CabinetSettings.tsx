import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { InputSection, SelectField } from '../../components/FormFields';
import { QuantityField } from '../../components/QuantityField';
import { SHELF_IDS, SHELF_WIDTH_CM, lightLayoutKey, type CabinetData, type Lamp, type LightPoint, type Shelf, type ShelfId } from './model';
import { CABINET_SOURCE, LAMP_NAME, SHELF_LABELS } from './profiles';

const centimetres = [{ label: 'cm', factor: 1 }];
const lux = [{ label: 'lx', factor: 1 }];
const ppfd = [{ label: 'µmol/m²/s', factor: 1 }];
const hours = [{ label: 'h', factor: 1 }];
const percent = [{ label: '%', factor: 1 }];
const degrees = [{ label: '°C', factor: 1 }];

function MeasurementRows({ points, onPoints, photonic = false }: { points: LightPoint[]; onPoints: (points: LightPoint[]) => void; photonic?: boolean }) {
  function updatePoint(index: number, values: Partial<LightPoint>) {
    onPoints(points.map((point, position) => position === index ? { ...point, ...values } : point));
  }

  return <div className="cabinet-stack">
    {points.map(({ distanceCm, lux: value }, index) => <div key={index} className="cabinet-measurement-row">
      <QuantityField label={`Abstand ${index + 1}`} value={Number.isNaN(distanceCm) ? undefined : distanceCm} units={centimetres}
        onValue={(distance) => updatePoint(index, { distanceCm: distance ?? NaN })} />
      <QuantityField label={`${photonic ? 'PPFD-Messwert' : 'Luxmesswert'} ${index + 1}`} value={Number.isNaN(value) ? undefined : value} units={photonic ? ppfd : lux}
        onValue={(reading) => updatePoint(index, { lux: reading ?? NaN })} />
      <Button variant="secondary" aria-label={`Messpunkt ${index + 1} entfernen`} onClick={() => onPoints(points.filter((_, position) => position !== index))}>Entfernen</Button>
    </div>)}
    <div><Button variant="secondary" onClick={() => onPoints([...points, { distanceCm: NaN, lux: NaN }])}>Messpunkt hinzufügen</Button></div>
  </div>;
}

function LampFields({ lamp, change }: { lamp: Lamp; change: (lamp: Lamp) => void }) {
  return <div className="cabinet-stack">
    <div className="cabinet-fields">
      <SelectField label="Etage" value={lamp.shelf} onChange={(event) => change({ ...lamp, shelf: event.currentTarget.value as ShelfId })}>
        {SHELF_IDS.map((id) => <option key={id} value={id}>{SHELF_LABELS[id]}</option>)}
      </SelectField>
      <QuantityField label="Lampenunterkante über Fachboden" value={lamp.heightCm} units={centimetres} onValue={(heightCm) => change({ ...lamp, heightCm: heightCm ?? NaN })} />
      <QuantityField label="Horizontale Position von links" value={(lamp.position ?? 0.5) * 100} units={percent}
        onValue={(position) => change({ ...lamp, position: position === undefined ? undefined : position / 100 })} />
      <QuantityField label="Beleuchtungsdauer pro Tag" value={lamp.hours ?? 12} units={hours} onValue={(value) => change({ ...lamp, hours: value })} />
    </div>
    <details className="cabinet-disclosure"><summary>Eigene PPFD-Messreihe</summary>
      <MeasurementRows photonic points={(lamp.ppfdPoints ?? []).map(({ distanceCm, ppfd }) => ({ distanceCm, lux: ppfd }))}
        onPoints={(points) => change({ ...lamp, ppfdPoints: points.map(({ distanceCm, lux }) => ({ distanceCm, ppfd: lux })) })} />
    </details>
  </div>;
}

export function CabinetSettings({ data, onSave, onClose }: {
  data: CabinetData;
  onSave: (candidate: CabinetData) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(data);
  const height = draft.shelves.top.heightCm;
  const commonHeight = SHELF_IDS.every((id) => draft.shelves[id].heightCm === height) ? height : undefined;

  function changeShelf(id: ShelfId, change: Partial<Shelf>) {
    setDraft((current) => ({ ...current, shelves: { ...current.shelves, [id]: { ...current.shelves[id], ...change } } }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const shelves = { ...draft.shelves };
    for (const id of SHELF_IDS) {
      const calibration = shelves[id].calibration;
      if (calibration && calibration.layoutKey !== lightLayoutKey(draft, id)) {
        shelves[id] = { ...shelves[id], calibration: data.shelves[id].calibration };
      }
    }
    onSave({ ...draft, shelves, plants: data.plants });
  }

  return <section className="tool-section cabinet-setup" id="cabinet-settings" aria-labelledby="cabinet-settings-title">
    <h2 className="tool-section-title" id="cabinet-settings-title">Vitrine einrichten</h2>
    <form className="cabinet-stack" onSubmit={submit}>
      <p className="field-description">Alle drei Fächer sind mit {SHELF_WIDTH_CM} cm Breite angesetzt. Die gemeinsame Innenhöhe ist ein Planungswert. <a href={CABINET_SOURCE}>IKEA RUDSTA</a></p>
      <InputSection title="Drei gleich hohe Fächer">
        <QuantityField label="Innenhöhe pro Fach" value={commonHeight} units={centimetres}
          onValue={(value) => setDraft((current) => {
            const shelves = { ...current.shelves };
            for (const id of SHELF_IDS) shelves[id] = { ...shelves[id], heightCm: value ?? NaN };
            return { ...current, shelves };
          })} />
      </InputSection>
      <InputSection title="Stellfläche" description="Planungsannahme für die automatische Platzierung und Optimierung.">
        <QuantityField label="Geschätzte Breite je Pflanze" value={draft.defaultFootprintCm ?? 12} units={centimetres}
          onValue={(defaultFootprintCm) => setDraft({ ...draft, defaultFootprintCm })} />
      </InputSection>
      <InputSection title="Beleuchtung" description={LAMP_NAME}>
        {(['lamp-1', 'lamp-2'] as const).map((id, index) => {
          const lamp = draft.lamps[id];
          return lamp ? <details className="cabinet-disclosure" key={id}><summary>Lampe {index + 1} · {SHELF_LABELS[lamp.shelf]}</summary>
            <LampFields lamp={lamp} change={(next) => setDraft({ ...draft, lamps: { ...draft.lamps, [id]: next } })} />
          </details> : <Button key={id} variant="secondary" onClick={() => setDraft({ ...draft, lamps: { ...draft.lamps,
            'lamp-2': { shelf: 'top', heightCm: Math.max(1, draft.shelves.top.heightCm - 2), position: 0.7, hours: 12 },
          } })}>Zweite Lampe hinzufügen</Button>;
        })}
      </InputSection>
      <details className="cabinet-disclosure"><summary>Etagen und Klima</summary>
        <div className="cabinet-stack">{SHELF_IDS.map((id) => {
          const shelf = draft.shelves[id];
          return <InputSection key={id} title={SHELF_LABELS[id]}><div className="cabinet-fields">
            <QuantityField label="Innenhöhe" value={shelf.heightCm} units={centimetres} onValue={(heightCm) => changeShelf(id, { heightCm: heightCm ?? NaN })} />
            <QuantityField label="Temperatur" value={shelf.temperatureC} units={degrees} onValue={(temperatureC) => changeShelf(id, { temperatureC })} />
            <QuantityField label="Relative Luftfeuchtigkeit" value={shelf.humidityPercent} units={percent} onValue={(humidityPercent) => changeShelf(id, { humidityPercent })} />
            <SelectField label="Luftzirkulation" value={shelf.airflow ?? ''} onChange={(event) => changeShelf(id, { airflow: event.currentTarget.value as Shelf['airflow'] || undefined })}>
              <option value="">Unbekannt</option><option value="low">Gering</option><option value="moderate">Mässig</option><option value="high">Hoch</option>
            </SelectField>
          </div></InputSection>;
        })}</div>
      </details>
      <details className="cabinet-disclosure"><summary>Lux-Messpunkte ergänzen</summary>
        <div className="cabinet-stack">
          <p className="field-description">Miss den Abstand bis zur nächstgelegenen LED und den Luxwert an der Blattposition. Verwende eine eigene Messreihe je Etage.</p>
          {SHELF_IDS.map((id) => {
            const layoutKey = lightLayoutKey(draft, id);
            const saved = draft.shelves[id].calibration;
            const points = saved?.layoutKey === layoutKey ? saved.points : [];
            const validGeometry = Object.values(draft.lamps).every((lamp) => Number.isFinite(lamp.heightCm) && lamp.heightCm > 0 && lamp.heightCm <= draft.shelves[lamp.shelf].heightCm) &&
              SHELF_IDS.every((shelf) => Number.isFinite(draft.shelves[shelf].heightCm) && draft.shelves[shelf].heightCm > 0);
            return <details className="cabinet-disclosure" key={id}>
              <summary>{SHELF_LABELS[id]}{points.length ? ` · ${points.length} Messpunkte` : ''}</summary>
              {validGeometry ? <div className="cabinet-stack">
                {saved && saved.layoutKey !== layoutKey && <p className="field-description">Die gespeicherte Messreihe gehört zu einer früheren Lampenanordnung.</p>}
                <MeasurementRows points={points} onPoints={(next) => changeShelf(id, { calibration: next.length ? { layoutKey, points: next } : undefined })} />
              </div> : <p className="field-description">Ergänze zuerst gültige Fach- und Lampenhöhen.</p>}
            </details>;
          })}
        </div>
      </details>
      <div className="cabinet-actions">
        <Button type="submit">Vitrine speichern</Button>
        <Button variant="secondary" onClick={onClose}>Abbrechen</Button>
      </div>
    </form>
  </section>;
}
