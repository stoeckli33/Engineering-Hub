import { useEffect, useId, useState, type CSSProperties } from 'react';
import { Button } from '../../components/Button';
import { ChartPanel } from '../../components/ToolContent';
import { LIGHT_AXIS_MAX_DISTANCE_CM, LIGHT_AXIS_MAX_LUX, lightSourceText, numberText } from './lightChartFormat';
import { lightOperatingPoint } from './lightOperatingPoint';
import { LightPlotAxes, lightPlotViewBox, lightPlotX, lightPlotY } from './LightPlotAxes';
import { assessLight, type CabinetData, type Plant } from './model';
import { getPlantProfile, SHELF_LABELS } from './profiles';
import { plantColour } from './placement';
import './cabinet-light-overview.css';

interface PlantPoint {
  plant: Plant;
  name: string;
  point: ReturnType<typeof lightOperatingPoint>;
}

interface MarkerGroup {
  x: number;
  y: number;
  members: PlantPoint[];
}

function groupPoints(data: CabinetData, hidden: ReadonlySet<string>) {
  const groups: MarkerGroup[] = [];
  for (const plant of data.plants) {
    if (hidden.has(plant.species)) continue;
    const point = lightOperatingPoint(data, plant);
    const member = { plant, name: plant.name?.trim() || getPlantProfile(plant.species).name, point };
    const x = lightPlotX(point.lux);
    const y = lightPlotY(point.distanceCm);
    const group = groups.find((item) => Math.hypot(item.x - x, item.y - y) < 18);
    if (group) group.members.push(member);
    else groups.push({ x, y, members: [member] });
  }
  return groups;
}

const lightRating = { low: 'Zu wenig Licht', target: 'Im Zielbereich', high: 'Zu viel Licht', unknown: 'Lichtwert offen' };

export function CabinetLightOverview({ data, selectedId, onSelect }: {
  data: CabinetData;
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const title = useId();
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const species = [...new Set(data.plants.map((plant) => plant.species))];
  const selectedSpecies = data.plants.find(({ id }) => id === selectedId)?.species;
  const groups = groupPoints(data, hidden);
  useEffect(() => {
    if (selectedSpecies) setHidden((current) => current.has(selectedSpecies) ? new Set([...current].filter((id) => id !== selectedSpecies)) : current);
  }, [selectedId, selectedSpecies]);
  return <div className="cabinet-light-overview">
    <ChartPanel title="Licht und Abstand in der Vitrine">
      {species.length > 1 && <div className="cabinet-actions" role="group" aria-label="Sorten im Diagramm">{species.map((id) => <Button key={id} variant="secondary"
        aria-pressed={!hidden.has(id)} onClick={() => setHidden((current) => {
          const next = new Set(current);
          if (next.has(id)) next.delete(id); else next.add(id);
          return next;
        })}><span className="plant-swatch" style={{ '--plant-colour': plantColour(id) } as CSSProperties} aria-hidden="true" />{getPlantProfile(id).name}</Button>)}</div>}
      {groups.length === 0 ? <p className="field-description">{species.length ? 'Alle Sorten sind ausgeblendet.' : 'Platziere eine Pflanze, um ihren Standort im Diagramm zu sehen.'}</p> : <>
        <svg className="cabinet-light-chart" viewBox={lightPlotViewBox} role="img" aria-labelledby={title}>
          <title id={title}>Lichtintensität und Abstand zur LED für alle Pflanzen. Die Nummern gehören zur Liste unter dem Diagramm.</title>
          <LightPlotAxes />
          {groups.map(({ x, y, members }, index) => {
            const selected = members.some(({ plant }) => plant.id === selectedId);
            return <g key={members[0].plant.id} className="cabinet-overview-marker" data-selected={selected} transform={`translate(${x} ${y})`}
              style={{ '--plant-colour': plantColour(selected && selectedSpecies ? selectedSpecies : members[0].plant.species) } as CSSProperties}>
              <title>{members.map(({ name }) => name).join(', ')}</title>
              {members.length > 1 && <circle className="cabinet-overview-overlap" r={13} />}
              <circle className="cabinet-overview-point" r={9} />
              <text textAnchor="middle" dy=".35em">{index + 1}</text>
              {members.length > 1 && <text className="cabinet-overview-count" x={x > 365 ? -16 : 16} dy=".35em"
                textAnchor={x > 365 ? 'end' : 'start'}>×{members.length}</text>}
            </g>;
          })}
        </svg>
        <ul className="cabinet-overview-groups" role="list">
          {groups.map(({ members }, index) => <li key={members[0].plant.id} className="cabinet-overview-group">
            <span className="cabinet-overview-number" aria-label={`Punkt ${index + 1}`}>{index + 1}</span>
            <div className="cabinet-overview-members">
              {members.length > 1 && <p className="field-description">{members.length} überlagerte Pflanzen</p>}
              {members.map(({ plant, name, point }) => {
                const rating = point.targetKnown ? assessLight(point.lux, point.target) : 'unknown';
                const outOfScale = point.lux > LIGHT_AXIS_MAX_LUX || point.distanceCm > LIGHT_AXIS_MAX_DISTANCE_CM;
                return <Button key={plant.id} variant="secondary" className="cabinet-overview-plant"
                  aria-pressed={plant.id === selectedId} onClick={() => onSelect(plant.id)}>
                  <strong><span className="plant-swatch" style={{ '--plant-colour': plantColour(plant.species) } as CSSProperties} aria-hidden="true" />{name} · {SHELF_LABELS[plant.shelf]}</strong>
                  <span>{point.distanceRangeCm && 'ca. '}{numberText(point.distanceCm)} cm · {numberText(point.lux)} Lux ({lightSourceText[point.source]})</span>
                  <span data-light-rating={rating}>{lightRating[rating]}{outOfScale && ' · Am Skalenrand dargestellt'}</span>
                </Button>;
              })}
            </div>
          </li>)}
        </ul>
      </>}
    </ChartPanel>
  </div>;
}
