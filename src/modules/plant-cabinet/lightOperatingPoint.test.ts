import { describe, expect, it } from 'vitest';
import { lightOperatingPoint } from './lightOperatingPoint';
import { createCabinet, lightLayoutKey, plantLight, recordLux, type Plant } from './model';

const plant: Plant = { id: 'monstera', species: 'monstera', stage: 'growing', shelf: 'middle', measurements: [] };

describe('Licht-Betriebspunkt', () => {
  it('zeichnet einen gemessenen Nullwert auch bei offener Pflanzenhöhe', () => {
    const data = createCabinet();
    const measured = recordLux(data, plant, 0);
    expect(lightOperatingPoint(data, measured)).toEqual({
      target: [2700, 10800], idealLux: 6750, idealDistanceCm: undefined, lux: 0, source: 'measured', deviationLux: -6750,
      distanceCm: 46, distanceRangeCm: [41, 51],
    });
  });

  it('schätzt anhand der Kategorie, bis die genaue Höhe vorliegt, und hält den Zielpunkt stabil', () => {
    const data = createCabinet();
    data.shelves.middle.calibration = { layoutKey: lightLayoutKey(data, plant.shelf), points: [
      { distanceCm: 40, lux: 8000 }, { distanceCm: 56, lux: 4800 },
    ] };

    expect(plantLight(data, plant).lux).toBeUndefined();
    expect(lightOperatingPoint(data, plant)).toMatchObject({
      lux: 6800, source: 'provisional', deviationLux: 50, distanceCm: 46, distanceRangeCm: [41, 51], idealDistanceCm: 46.25,
    });
    expect(lightOperatingPoint(data, { ...plant, heightCm: 24 })).toMatchObject({
      lux: 7600, source: 'estimated', deviationLux: 850, distanceCm: 42, distanceRangeCm: undefined, idealDistanceCm: 46.25,
    });
  });

  it('lässt den Istwert ohne passende Abdeckung offen', () => {
    const data = createCabinet();
    data.shelves.middle.calibration = { layoutKey: lightLayoutKey(data, plant.shelf), points: [
      { distanceCm: 52, lux: 4500 }, { distanceCm: 60, lux: 3000 },
    ] };
    expect(lightOperatingPoint(data, plant)).toMatchObject({
      idealLux: 6750, lux: undefined, source: undefined, deviationLux: undefined, distanceRangeCm: [41, 51],
    });
    expect(lightOperatingPoint(data, { ...plant, heightCm: 24 })).toMatchObject({
      lux: undefined, distanceCm: 42, distanceRangeCm: undefined,
    });
  });

  it('schätzt den Blattabstand für alle drei Grössenkategorien', () => {
    const data = createCabinet();
    expect(lightOperatingPoint(data, { ...plant, stage: 'young' }).distanceCm).toBe(56);
    expect(lightOperatingPoint(data, plant).distanceCm).toBe(46);
    expect(lightOperatingPoint(data, { ...plant, stage: 'mature' }).distanceCm).toBe(36);
  });
});
