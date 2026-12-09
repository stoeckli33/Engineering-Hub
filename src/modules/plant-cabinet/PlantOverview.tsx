import { useState, type CSSProperties } from 'react';
import { Button } from '../../components/Button';
import { SelectField } from '../../components/FormFields';
import { DataTable } from '../../components/ToolContent';
import { totalPlantHeight } from './cabinetLighting';
import { numberText } from './lightChartFormat';
import { SHELF_IDS, type CabinetData } from './model';
import { assessPlacement, conditionLabels, plantColour } from './placement';
import { getPlantProfile, SHELF_LABELS } from './profiles';

export function PlantOverview({ data, selectedId, onSelect }: { data: CabinetData; selectedId?: string; onSelect: (id: string) => void }) {
  const [sort, setSort] = useState('name');
  const plants = data.plants.map((plant) => ({ plant, name: plant.name || getPlantProfile(plant.species).name, condition: assessPlacement(data, plant) }));
  plants.sort((a, b) => {
    if (sort === 'shelf') return SHELF_IDS.indexOf(a.plant.shelf) - SHELF_IDS.indexOf(b.plant.shelf);
    if (sort === 'height') return (totalPlantHeight(b.plant) ?? -1) - (totalPlantHeight(a.plant) ?? -1);
    if (sort === 'score') return (b.condition.score ?? -1) - (a.condition.score ?? -1);
    return a.name.localeCompare(b.name, 'de-CH');
  });
  return <details className="tool-section cabinet-disclosure"><summary>Pflanzenübersicht · {plants.length} {plants.length === 1 ? 'Pflanze' : 'Pflanzen'}</summary>
    {plants.length === 0 ? <p className="field-description">In der Vitrine stehen noch keine Pflanzen.</p> : <div className="cabinet-stack">
      <SelectField label="Sortieren nach" value={sort} onChange={(event) => setSort(event.currentTarget.value)}>
        <option value="name">Pflanzenname</option><option value="shelf">Etage</option><option value="height">Höhe</option><option value="score">Eignung</option>
      </SelectField>
      <DataTable><thead><tr>{['Pflanze', 'Höhe', 'Etage', 'Lampenabstand', 'Lichtversorgung', 'Status'].map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
        <tbody>{plants.map(({ plant, name, condition }) => <tr key={plant.id} data-selected={plant.id === selectedId}>
          <th scope="row"><Button variant="secondary" aria-pressed={plant.id === selectedId} onClick={() => onSelect(plant.id)}>
            <span className="plant-swatch" style={{ '--plant-colour': plantColour(plant.species) } as CSSProperties} aria-hidden="true" />{name}</Button></th>
          <td>{totalPlantHeight(plant) === undefined ? '–' : `${numberText(totalPlantHeight(plant)!)} cm`}</td>
          <td>{SHELF_LABELS[plant.shelf]}</td>
          <td>{condition.lighting.distanceCm === undefined ? '–' : `${numberText(condition.lighting.distanceCm)} cm`}</td>
          <td>{condition.lighting.ppfd === undefined ? '–' : `${numberText(condition.lighting.ppfd)} µmol/m²/s`}</td>
          <td><span data-plant-condition={condition.condition}>{conditionLabels[condition.condition]}</span></td>
        </tr>)}</tbody>
      </DataTable>
    </div>}
  </details>;
}
