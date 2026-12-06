import { ChartPanel } from '../../components/ToolContent';
import { LIGHT_AXIS_MAX_LUX, lightSourceText, numberText } from './lightChartFormat';
import { lightOperatingPoint } from './lightOperatingPoint';
import type { CabinetData } from './model';
import { PROFILES, SHELF_LABELS } from './profiles';
import './cabinet-light-overview.css';

function deviationText(value: number) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${numberText(Math.abs(value))} Lux zur Zielmitte`;
}

export function CabinetLightOverview({ data }: { data: CabinetData }) {
  if (!data.plants.length) return null;

  const specimensPerName = new Map<string, number>();
  const comparisons = data.plants.map((plant) => {
    const name = plant.name?.trim() || PROFILES[plant.species].name;
    const nameKey = JSON.stringify([plant.shelf, name]);
    const ordinal = (specimensPerName.get(nameKey) ?? 0) + 1;
    specimensPerName.set(nameKey, ordinal);
    return { plant, name, nameKey, ordinal, point: lightOperatingPoint(data, plant) };
  });
  const limit = LIGHT_AXIS_MAX_LUX;
  const percent = (lux: number) => `${Math.min(lux / limit, 1) * 100}%`;

  return <div className="cabinet-light-overview">
    <ChartPanel title="Lichtvergleich pro Pflanze">
      <ul className="cabinet-overview-legend" role="list">
        <li><span className="cabinet-overview-key" data-marker="band" aria-hidden="true" />Zielbereich</li>
        <li><span className="cabinet-overview-key" data-marker="ideal" aria-hidden="true" />Zielmitte</li>
        <li><span className="cabinet-overview-key" data-marker="actual" aria-hidden="true" />Istwert</li>
      </ul>
      <p className="field-description">Die Zielmitte ist ein Richtwert. Der grosse Kreis steht für eine geschätzte Pflanzenhöhe.</p>
      <div className="cabinet-overview-scale" aria-hidden="true">
        <span>0</span><span>{numberText(limit / 2)}</span><span>{numberText(limit)} Lux</span>
      </div>
      <ul className="cabinet-overview-rows" role="list">
        {comparisons.map(({ plant, name, nameKey, ordinal, point }) => {
          const { target, idealLux, lux, source, deviationLux, distanceRangeCm } = point;
          const heightMissing = distanceRangeCm !== undefined;

          return <li key={plant.id} className="cabinet-overview-row" data-height-missing={heightMissing}>
            <div className="cabinet-overview-meta">
              <strong>{name}{(specimensPerName.get(nameKey) ?? 0) > 1 && ` · Exemplar ${ordinal}`}</strong>
              <span className="field-description">
                {SHELF_LABELS[plant.shelf]}{heightMissing && <span className="visually-hidden"> · Pflanzenhöhe offen</span>}
              </span>
            </div>
            <div className="cabinet-overview-track" aria-hidden="true">
              <span className="cabinet-overview-band" style={{ insetInlineStart: percent(target[0]), inlineSize: percent(target[1] - target[0]) }} />
              <span className="cabinet-overview-ideal" style={{ insetInlineStart: percent(idealLux) }} />
              {lux !== undefined && <span className="cabinet-overview-actual" data-light-source={source}
                style={{ insetInlineStart: percent(lux) }} />}
            </div>
            <div className="cabinet-overview-meta field-description">
              <span>Ziel {numberText(target[0])}–{numberText(target[1])} Lux · Mitte {numberText(idealLux)} Lux</span>
              {lux === undefined
                ? <span className="cabinet-overview-open"><span className="cabinet-overview-key" data-marker="open" aria-hidden="true" />Istwert offen</span>
                : <span>Ist {numberText(lux)} Lux{source && ` (${lightSourceText[source]})`}
                  {lux > limit && ' · ausserhalb der Skala'}{deviationLux !== undefined && ` · ${deviationText(deviationLux)}`}</span>}
            </div>
          </li>;
        })}
      </ul>
    </ChartPanel>
  </div>;
}
