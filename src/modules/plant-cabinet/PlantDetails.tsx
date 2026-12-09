import { type CSSProperties } from 'react';
import { Button } from '../../components/Button';
import { InputField, SelectField } from '../../components/FormFields';
import { QuantityField } from '../../components/QuantityField';
import { CalculationValues } from '../../components/CalculationTemplate';
import { plantPosition, totalPlantHeight } from './cabinetLighting';
import { PlantProfileFacts } from './PlantDatabasePage';
import { PlantLightChart } from './PlantLightChart';
import { lightOperatingPoint } from './lightOperatingPoint';
import { numberText } from './lightChartFormat';
import { placementIssue, recordLux, SHELF_IDS, type CabinetData, type Plant, type ShelfId } from './model';
import { assessPlacement, conditionLabels, plantColour } from './placement';
import { getPlantProfile, SHELF_LABELS } from './profiles';

const cm = [{ label: 'cm', factor: 1 }];
const lux = [{ label: 'lx', factor: 1 }];

export function PlantDetails({ data, plant, onUpdate, onMove, onClose, onRemove }: {
  data: CabinetData; plant: Plant; onUpdate: (plant: Plant) => void; onMove: (id: string, shelf: ShelfId, position?: number) => void;
  onClose: () => void; onRemove: () => void;
}) {
  const profile = getPlantProfile(plant.species);
  const name = plant.name || profile.name;
  const condition = assessPlacement(data, plant);
  const light = condition.lighting;
  const colour = plantColour(plant.species);

  return <section className="tool-section cabinet-stack" id="cabinet-plant-details" aria-label={name}>
    <div className="cabinet-sheet-heading"><h2 className="tool-section-title"><span className="plant-swatch" style={{ '--plant-colour': colour } as CSSProperties} aria-hidden="true" />{name}</h2>
      <Button variant="secondary" aria-label="Pflanzendetails schliessen" onClick={onClose}>×</Button></div>
    <details className="cabinet-disclosure" open><summary>Pflanze bearbeiten</summary>
      <div className="cabinet-fields">
        <InputField label="Individuelle Bezeichnung" value={plant.name ?? ''} onChange={(event) => onUpdate({ ...plant, name: event.currentTarget.value })} />
        <QuantityField label={plant.potHeightCm === undefined ? 'Pflanzenhöhe inklusive Topf' : 'Pflanzenhöhe ab Substrat'} value={plant.heightCm} units={cm}
          description={plant.potHeightCm === undefined ? 'Vom Fachboden bis zum höchsten Blatt messen.' : `Topfhöhe ${numberText(plant.potHeightCm)} cm wird hinzugerechnet.`}
          onValue={(heightCm) => onUpdate({ ...plant, heightCm })} />
      </div>
    </details>
    <details className="cabinet-disclosure"><summary>Position ändern</summary>
      <div className="cabinet-fields">
        <SelectField label="Etage" value={plant.shelf} onChange={(event) => onMove(plant.id, event.currentTarget.value as ShelfId)}>
          {SHELF_IDS.map((shelf) => <option key={shelf} value={shelf} disabled={Boolean(placementIssue(data, shelf, totalPlantHeight(plant)))}>{SHELF_LABELS[shelf]}</option>)}
        </SelectField>
        <div className="cabinet-actions" role="group" aria-label="Position im Fach">
          <Button variant="secondary" onClick={() => onMove(plant.id, plant.shelf, plantPosition(data, plant) - 0.15)}>Nach links</Button>
          <Button variant="secondary" onClick={() => onMove(plant.id, plant.shelf, plantPosition(data, plant) + 0.15)}>Nach rechts</Button>
        </div>
      </div>
    </details>
    <details className="cabinet-disclosure"><summary>Pflanzeneigenschaften</summary>
      <PlantProfileFacts profile={profile} />
      {plant.notes && <p className="field-description">Gespeicherte Notiz · {plant.notes}</p>}
      {plant.watering && <p className="field-description">Bisherige Bewässerung · {plant.watering}</p>}
      {plant.variety && <p className="field-description">Bisherige Sortenangabe · {plant.variety}</p>}
      {plant.humidity && <p className="field-description">Bisherige Feuchteangabe · {plant.humidity}</p>}
    </details>
    <details className="cabinet-disclosure" open><summary>Zielwertdiagramm</summary>
      <PlantLightChart name={name} light={light} operatingPoint={lightOperatingPoint(data, plant, light)} colour={colour} />
    </details>
    <details className="cabinet-disclosure" open><summary>Aktuelle Wachstumsbedingungen</summary>
      <p data-plant-condition={condition.condition}><strong>{conditionLabels[condition.condition]}</strong>{condition.score !== undefined && ` · ${condition.score}/100`}</p>
      <p className="field-description">{condition.reason} {condition.known < 5 && `${condition.known} von 5 Licht- und Klimakriterien sind auswertbar.`} {light.shadeEstimated && 'Mögliche Abschattung eingerechnet.'}</p>
      <CalculationValues format={numberText} values={[
        { label: 'PPFD', value: light.ppfd, unit: 'µmol/m²/s', primary: true },
        { label: 'DLI', value: light.dli, unit: 'mol/m²/Tag', primary: true },
        { label: 'Lampenabstand', value: light.distanceCm, unit: 'cm' },
      ]} />
      {light.ppfdSource && <p className="field-description">{light.ppfdSource === 'model' ? 'PPFD und DLI geschätzt · LED-Modell' : light.ppfdSource === 'calibration'
        ? 'PPFD aus Lampenmessreihe · DLI berechnet' : 'PPFD grob aus Lux umgerechnet · DLI berechnet'}</p>}
    </details>
    <details className="cabinet-disclosure"><summary>Eigener Lichtmesswert</summary>
      <QuantityField label="Beleuchtungsstärke am Blatt" value={light.source === 'measured' ? light.lux : undefined} units={lux}
        description="Der Messwert gilt für die aktuelle Höhe und Position." onValue={(value) => onUpdate(recordLux(data, plant, value))} />
    </details>
    <details className="cabinet-disclosure"><summary>Aus der Vitrine entfernen</summary>
      <Button variant="secondary" onClick={onRemove}>Exemplar entfernen</Button>
    </details>
  </section>;
}
