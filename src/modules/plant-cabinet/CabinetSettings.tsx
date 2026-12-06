import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { InputSection } from '../../components/FormFields';
import { QuantityField } from '../../components/QuantityField';
import { SHELF_IDS, SHELF_WIDTH_CM, lightLayoutKey, type CabinetData, type LightPoint, type Shelf, type ShelfId } from './model';
import { CABINET_SOURCE, LAMP_NAME, SHELF_LABELS } from './profiles';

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
      <InputSection title="Beleuchtung oben" description={LAMP_NAME}>
        <QuantityField label="Lampenunterkante über oberstem Fachboden" value={draft.lamps['lamp-1'].heightCm} units={centimetres} onValue={(heightCm) => {
          setDraft({ ...draft, lamps: { 'lamp-1': { shelf: 'top', heightCm: heightCm ?? NaN } } });
        }} />
      </InputSection>
      <details className="cabinet-disclosure"><summary>Lux-Messpunkte ergänzen</summary>
        <div className="cabinet-stack">
          <p className="field-description">Miss den Abstand bis zur LED oben und den Luxwert an der Blattposition. Verwende eine eigene Messreihe je Etage. Glasböden und andere Pflanzen können das Licht abschwächen.</p>
          {SHELF_IDS.map((id) => {
            const layoutKey = lightLayoutKey(draft, id);
            const saved = draft.shelves[id].calibration;
            const points = saved?.layoutKey === layoutKey ? saved.points : [];
            const lampHeight = draft.lamps['lamp-1'].heightCm;
            const validGeometry = Number.isFinite(lampHeight) && lampHeight > 0 && lampHeight <= draft.shelves.top.heightCm &&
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
