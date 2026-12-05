import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { InputSection, SelectField } from '../../components/FormFields';
import { QuantityField } from '../../components/QuantityField';
import { LAMP_IDS, SHELF_IDS, lightLayoutKey, type CabinetData, type LightPoint, type Shelf, type ShelfId } from './model';
import { LAMP_NAME, SHELF_LABELS } from './profiles';

const centimetres = [{ label: 'cm', factor: 1 }];
const lux = [{ label: 'lx', factor: 1 }];

function MeasurementRows({ points, onPoints }: { points: LightPoint[]; onPoints: (points: LightPoint[]) => void }) {
  function updatePoint(index: number, values: Partial<LightPoint>) {
    onPoints(points.map((point, position) => position === index ? { ...point, ...values } : point));
  }

  return <div className="cabinet-stack">
    {points.map(({ distanceCm, lux: value }, index) => <div key={index} className="cabinet-measurement-row">
      <QuantityField label={`Abstand ${index + 1}`} value={Number.isNaN(distanceCm) ? undefined : distanceCm} units={centimetres}
        onValue={(distance) => updatePoint(index, { distanceCm: distance ?? NaN })} />
      <QuantityField label={`Luxmesswert ${index + 1}`} value={Number.isNaN(value) ? undefined : value} units={lux}
        onValue={(reading) => updatePoint(index, { lux: reading ?? NaN })} />
      <Button variant="secondary" aria-label={`Messpunkt ${index + 1} entfernen`} onClick={() => onPoints(points.filter((_, position) => position !== index))}>Entfernen</Button>
    </div>)}
    <div><Button variant="secondary" onClick={() => onPoints([...points, { distanceCm: NaN, lux: NaN }])}>Messpunkt hinzufügen</Button></div>
  </div>;
}

export function CabinetSettings({ data, onSave, onClose }: {
  data: CabinetData;
  onSave: (candidate: CabinetData) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(data);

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
      <p className="field-description">Miss die Fachhöhe und die Höhe der Lampenunterkante jeweils ab dem Fachboden.</p>
      <div className="cabinet-shelf-settings">
        {SHELF_IDS.map((id) => <InputSection key={id} title={SHELF_LABELS[id]}>
          <QuantityField label="Fachhöhe" value={draft.shelves[id].heightCm} units={centimetres} onValue={(heightCm) => changeShelf(id, { heightCm: heightCm ?? NaN })} />
          <QuantityField label="Stellplätze" value={draft.shelves[id].capacity} onValue={(capacity) => changeShelf(id, { capacity: capacity ?? NaN })} />
        </InputSection>)}
      </div>
      <div className="cabinet-fields">
        {LAMP_IDS.map((id, index) => <InputSection key={id} title={`Lampe ${index + 1}`} description={LAMP_NAME}>
          <SelectField label={`Etage für Lampe ${index + 1}`} value={draft.lamps[id].shelf} onChange={(event) => {
            const shelf = event.currentTarget.value as ShelfId;
            setDraft({ ...draft, lamps: { ...draft.lamps, [id]: { ...draft.lamps[id], shelf } } });
          }}>
            {SHELF_IDS.map((shelf) => <option key={shelf} value={shelf}>{SHELF_LABELS[shelf]}</option>)}
          </SelectField>
          <QuantityField label="Lampenunterkante" value={draft.lamps[id].heightCm} units={centimetres} onValue={(heightCm) => {
            setDraft({ ...draft, lamps: { ...draft.lamps, [id]: { ...draft.lamps[id], heightCm: heightCm ?? NaN } } });
          }} />
        </InputSection>)}
      </div>
      <details className="cabinet-disclosure"><summary>Lux-Messpunkte ergänzen</summary>
        <div className="cabinet-stack">
          <p className="field-description">Miss am geplanten Blattstandort. Bei zwei Lampen auf derselben Etage misst du mit beiden eingeschaltet und beziehst den Abstand auf die tiefere Lampenunterkante.</p>
          {SHELF_IDS.map((id) => {
            const layoutKey = lightLayoutKey(draft, id);
            const saved = draft.shelves[id].calibration;
            const points = saved?.layoutKey === layoutKey ? saved.points : [];
            const lamps = LAMP_IDS.map((lamp) => draft.lamps[lamp]).filter(({ shelf }) => shelf === id);
            const validGeometry = lamps.every(({ heightCm }) => Number.isFinite(heightCm) && heightCm > 0 && heightCm <= draft.shelves[id].heightCm);
            return <details className="cabinet-disclosure" key={id}>
              <summary>{SHELF_LABELS[id]}{points.length ? ` · ${points.length} Messpunkte` : ''}</summary>
              {lamps.length > 0 && validGeometry ? <div className="cabinet-stack">
                {saved && saved.layoutKey !== layoutKey && <p className="field-description">Die gespeicherte Messreihe gehört zu einer früheren Lampenanordnung.</p>}
                <MeasurementRows points={points} onPoints={(next) => changeShelf(id, { calibration: next.length ? { layoutKey, points: next } : undefined })} />
              </div> : <p className="field-description">{lamps.length ? 'Ergänze zuerst eine gültige Fach- und Lampenhöhe.' : 'Ordne dieser Etage zuerst eine Lampe zu.'}</p>}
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
