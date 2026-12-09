import { describe, expect, it } from 'vitest';
import { dailyLightIntegral, totalPlantHeight } from './cabinetLighting';
import { lightOperatingPoint } from './lightOperatingPoint';
import { createCabinet, plantLight, recordLux, type Plant } from './model';
import { parseCabinet } from './persistence';
import { assessPlacement, optimizeCabinet, placementOptions, plantColour } from './placement';
import { hasPlantProfile } from './profiles';

const plant: Plant = { id: 'a', species: 'monstera', stage: 'young', shelf: 'top', heightCm: 18, measurements: [] };

describe('Guide-Lichtmodell', () => {
  it('summiert unabhängig eingestellte Beleuchtungszeiten und validiert die Grenzwerte', () => {
    expect(dailyLightIntegral([{ ppfd: 100, hours: 8 }, { ppfd: 50, hours: 12 }])).toBeCloseTo(5.04);
    expect(dailyLightIntegral([{ ppfd: Infinity, hours: 12 }])).toBeUndefined();
    expect(dailyLightIntegral([{ ppfd: 60, hours: 25 }])).toBeUndefined();
    const data = createCabinet();
    data.lamps = {
      'lamp-1': { shelf: 'top', heightCm: 48, position: 0.5, hours: 8, ppfdPoints: [{ distanceCm: 10, ppfd: 140 }, { distanceCm: 30, ppfd: 100 }] },
      'lamp-2': { shelf: 'top', heightCm: 48, position: 0.5, hours: 12, ppfdPoints: [{ distanceCm: 30, ppfd: 50 }] },
    };
    const light = plantLight(data, { ...plant, position: 0.5 });
    expect(light).toMatchObject({ ppfd: 150, ppfdSource: 'calibration', distanceCm: 30 });
    expect(light.dli).toBeCloseTo(5.04);
    expect(plantLight(data, { ...plant, position: 0.5, heightCm: 28 }).ppfd).toBeGreaterThan(150);
  });

  it('berücksichtigt Topfhöhe, horizontale Distanz und zugehörige eigene Messwerte', () => {
    const data = createCabinet();
    const specimen = { ...plant, position: 0.3, potHeightCm: 5 };
    expect(totalPlantHeight(specimen)).toBe(23);
    const centre = plantLight(data, specimen);
    const edge = plantLight(data, { ...specimen, position: 0.1 });
    expect(edge.distanceCm).toBeGreaterThan(centre.distanceCm!);
    const measured = recordLux(data, specimen, 6700);
    expect(plantLight(data, measured).ppfd).toBe(100);
    expect(plantLight(data, { ...measured, position: 0.1 }).ppfdSource).toBe('model');
    expect(parseCabinet(JSON.stringify({ ...data, plants: [measured] })).plants[0].measurements).toEqual(measured.measurements);
  });

  it('behält historische Luxwerte aus einem unveränderten Zweilampenaufbau', () => {
    const data = createCabinet();
    data.lamps = { 'lamp-1': { shelf: 'top', heightCm: 58 }, 'lamp-2': { shelf: 'middle', heightCm: 50 } };
    const saved = { ...plant, shelf: 'middle' as const, measurements: [{ siteKey: JSON.stringify([JSON.stringify(['middle', 60, [['lamp-2', 50]]]), 18]), lux: 4000 }] };
    const restored = parseCabinet(JSON.stringify({ ...data, plants: [saved] }));
    expect(plantLight(restored, restored.plants[0]).lux).toBe(4000);
    expect(plantLight(restored, recordLux(restored, restored.plants[0], undefined)).lux).toBeUndefined();
  });

  it('zeigt für einen noch fehlenden Katalogdatensatz keinen erfundenen Zielbereich', () => {
    const specimen = { ...plant, species: 'catalog-unbekannt', position: 0.3 };
    expect(lightOperatingPoint(createCabinet(), specimen)).toMatchObject({ targetKnown: false, targetDistanceRangeCm: undefined });
  });
});

describe('Platzierung und Belegung', () => {
  it('weist zu hohe und vollständig belegte Fächer ab', () => {
    const data = { ...createCabinet(), defaultFootprintCm: 30 };
    expect(placementOptions(data, { ...plant, heightCm: 61 })).toEqual([]);
    data.plants = [{ ...plant, id: 'slot-1', position: 0.25 }, { ...plant, id: 'slot-2', position: 0.75 }];
    expect(placementOptions(data, plant, 'top')).toHaveLength(0);
    expect(placementOptions(data, plant).every((option) => option.plant.shelf !== 'top')).toBe(true);
  });

  it('schlägt interne und etagenübergreifende Positionen vor, hält gleiche Züchtungsfarben und trennt Datenbank vom Bestand', () => {
    const data = createCabinet();
    const one = placementOptions(data, plant)[0].plant;
    data.plants.push(one);
    const second = placementOptions(data, { ...plant, id: 'b' })[0].plant;
    expect(second.id).not.toBe(one.id);
    expect(plantColour(one.species)).toBe(plantColour(second.species));
    expect(placementOptions(data, one, 'middle', 0.8)[0].plant).toMatchObject({ shelf: 'middle', position: 0.8 });
    expect(placementOptions(data, one, one.shelf, 0.1)[0].plant.position).toBe(0.1);
    expect(assessPlacement(data, { ...plant, species: 'catalog-unbekannt' }).condition).toBe('unknown');
    data.plants = [];
    expect(hasPlantProfile('monstera')).toBe(true);
  });

  it('erzeugt eine Vorschau ohne Mutation und behält individuelle IDs', () => {
    const data = createCabinet();
    data.plants = [{ ...plant, shelf: 'bottom', position: 0.5 }, { ...plant, id: 'b', shelf: 'middle', position: 0.5 }];
    const previous = JSON.stringify(data);
    const result = optimizeCabinet(data);
    expect(result?.plants.map(({ id }) => id)).toEqual(['a', 'b']);
    expect(JSON.stringify(data)).toBe(previous);
  });
});
