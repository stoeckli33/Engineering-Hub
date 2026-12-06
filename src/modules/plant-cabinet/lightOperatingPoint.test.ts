import { describe, expect, it } from 'vitest';
import { lightOperatingPoint } from './lightOperatingPoint';
import { createCabinet, lightLayoutKey, plantLight, recordLux, type Plant } from './model';

const plant: Plant = { id: 'monstera', species: 'monstera', stage: 'growing', shelf: 'middle', measurements: [] };

describe('Licht-Betriebspunkt', () => {
  it('zeichnet einen gemessenen Nullwert auch bei offener Pflanzenhöhe', () => {
    const data = createCabinet();
    const measured = recordLux(data, plant, 0);
    expect(lightOperatingPoint(data, measured)).toMatchObject({
      target: [2700, 10800], idealLux: 6750, idealSource: 'model', lux: 0, source: 'measured', deviationLux: -6750,
      distanceCm: 98, distanceRangeCm: [93, 103],
    });
  });

  it('schätzt anhand der Kategorie, bis die genaue Höhe vorliegt, und hält den Zielpunkt stabil', () => {
    const data = createCabinet();
    data.shelves.middle.calibration = { layoutKey: lightLayoutKey(data, plant.shelf), points: [
      { distanceCm: 92, lux: 8000 }, { distanceCm: 108, lux: 4800 },
    ] };

    expect(plantLight(data, plant).lux).toBeUndefined();
    expect(lightOperatingPoint(data, plant)).toMatchObject({
      lux: 6800, source: 'provisional', deviationLux: 50, distanceCm: 98, distanceRangeCm: [93, 103], idealDistanceCm: 98.25, idealSource: 'calibration',
    });
    expect(lightOperatingPoint(data, { ...plant, heightCm: 24 })).toMatchObject({
      lux: 7600, source: 'estimated', deviationLux: 850, distanceCm: 94, distanceRangeCm: undefined, idealDistanceCm: 98.25,
    });
  });

  it('schätzt Zielabstand und Standortwerte, wenn die Messreihe den Bereich nicht abdeckt', () => {
    const data = createCabinet();
    data.shelves.middle.calibration = { layoutKey: lightLayoutKey(data, plant.shelf), points: [
      { distanceCm: 104, lux: 4500 }, { distanceCm: 112, lux: 3000 },
    ] };
    expect(lightOperatingPoint(data, plant)).toMatchObject({
      idealLux: 6750, idealSource: 'model', source: 'model', distanceRangeCm: [93, 103],
    });
    expect(lightOperatingPoint(data, { ...plant, heightCm: 24 })).toMatchObject({
      source: 'model', distanceCm: 94, distanceRangeCm: undefined,
    });
    const top = lightOperatingPoint(data, { ...plant, shelf: 'top' });
    const middle = lightOperatingPoint(data, plant);
    expect(top.lux).toBeGreaterThan(middle.lux);
    expect(top.idealDistanceCm).toBe(middle.idealDistanceCm);
    expect(middle.idealDistanceCm).toBeGreaterThan(0);
  });

  it('schätzt den Blattabstand für alle drei Grössenkategorien', () => {
    const data = createCabinet();
    expect(lightOperatingPoint(data, { ...plant, stage: 'young' }).distanceCm).toBe(108);
    expect(lightOperatingPoint(data, plant).distanceCm).toBe(98);
    expect(lightOperatingPoint(data, { ...plant, stage: 'mature' }).distanceCm).toBe(88);
  });
});
