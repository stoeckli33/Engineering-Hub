import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlantLightChart } from './PlantLightChart';
import { lightPlotY } from './LightPlotAxes';
import { lightOperatingPoint } from './lightOperatingPoint';
import { createCabinet, lightLayoutKey, plantLight, recordLux, type CabinetData, type Plant } from './model';

const plant: Plant = { id: 'pothos', species: 'pothos', stage: 'young', shelf: 'middle', measurements: [] };

function renderChart(data: CabinetData, specimen = plant) {
  const light = plantLight(data, specimen);
  return renderToStaticMarkup(<PlantLightChart name="Goldene Efeutute" light={light} operatingPoint={lightOperatingPoint(data, specimen, light)} />);
}

describe('Optimalaufstellung', () => {
  it('zeigt ohne Messdaten einen geschätzten Ziel- und Standortpunkt', () => {
    const markup = renderChart(createCabinet());
    const targetY = Number(markup.match(/class="cabinet-ideal-point"[^>]* transform="translate\([\d.]+ ([\d.]+)\)"/)?.[1]);
    expect(targetY).toBeGreaterThan(21);
    expect(targetY).toBeLessThan(207);
    expect(markup).toContain('LED-Modell');
    expect(markup).toContain('class="cabinet-actual-point"');
    expect(markup).not.toContain('class="cabinet-chart-ideal-guide"');
  });

  it('zeichnet den Zielpunkt am Abstand aus der Messreihe', () => {
    const data = createCabinet();
    data.shelves.middle.calibration = { layoutKey: lightLayoutKey(data, 'middle'), points: [
      { distanceCm: 70, lux: 4250 }, { distanceCm: 90, lux: 2250 },
    ] };
    const markup = renderChart(data);
    expect(Number(markup.match(/class="cabinet-ideal-point"[^>]* transform="translate\([\d.]+ ([\d.]+)\)"/)?.[1])).toBeCloseTo(lightPlotY(80));
    expect(markup).toContain('bei ca. 80 cm');
    expect(markup).not.toContain('class="cabinet-chart-ideal-guide"');
  });

  it('behält einen tatsächlich gemessenen Punkt auf der 0-cm-Linie', () => {
    const data = createCabinet();
    const specimen = recordLux(data, { ...plant, shelf: 'top', heightCm: data.lamps['lamp-1'].heightCm }, 4000);
    const markup = renderChart(data, specimen);
    expect(markup).toMatch(/class="cabinet-actual-point"[^>]* cy="21"/);
    expect(markup).toMatch(/<g clip-path="url\(#[^)]+\)">.*<g class="cabinet-specimen-point"/);
  });
});
