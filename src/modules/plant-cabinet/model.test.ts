import { afterEach, describe, expect, it, vi } from 'vitest';
import { assessLight, createCabinet, evaluatePlacement, lightLayoutKey, placementIssue, plantLight, recordLux,
  type CabinetData, type LightPoint, type Plant, type ShelfId } from './model';
import { checkCabinet, parseCabinet, readCabinet, saveCabinet } from './persistence';
import { PROFILES } from './profiles';

const young: Plant = { id: 'monstera-young', species: 'monstera', stage: 'young', shelf: 'top', heightCm: 12, measurements: [] };
const mature: Plant = { id: 'monstera-mature', species: 'monstera', stage: 'mature', shelf: 'bottom', heightCm: 28, measurements: [] };

function setCalibration(data: CabinetData, shelf: ShelfId, points: LightPoint[]) {
  data.shelves[shelf].calibration = { layoutKey: lightLayoutKey(data, shelf), points };
}

afterEach(() => vi.unstubAllGlobals());

describe('Platzierung in der Vitrine', () => {
  it('empfiehlt passende Etagen unabhängig von der Anzahl platzierter Pflanzen', () => {
    const data = createCabinet();
    const [minimum, maximum] = PROFILES.monstera.targetLux;
    const readings = [{ distanceCm: 10, lux: maximum }, { distanceCm: 30, lux: minimum }];
    setCalibration(data, 'top', readings);
    setCalibration(data, 'middle', readings.map(({ distanceCm, lux }) => ({ distanceCm: distanceCm + 32, lux })));
    data.plants = Array.from({ length: 5 }, (_, index) => ({ ...young, id: `plant-${index}` }));
    expect(evaluatePlacement(data, young)).toMatchObject({ kind: 'auto', shelf: 'top' });
    expect(checkCabinet(data).plants).toHaveLength(5);
  });

  it('bietet bei fehlender Höhe oder unbelegter Beleuchtungsstärke Etagen zur manuellen Wahl', () => {
    const data = createCabinet();
    expect(evaluatePlacement(data, { ...young, heightCm: undefined })).toMatchObject({
      kind: 'manual', options: [
        { shelf: 'top', status: 'unknown', reason: expect.stringContaining('Luxmesswert') },
        { shelf: 'middle', status: 'unknown' },
        { shelf: 'bottom', status: 'unknown' },
      ],
    });
    setCalibration(data, 'middle', [{ distanceCm: 54, lux: 0 }]);
    expect(evaluatePlacement(data, young).options[1]).toMatchObject({ status: 'outside-target', reason: expect.stringContaining('Geschätzt 0 lx') });
  });

  it('prüft die Höhe gegen Fach und Lampe', () => {
    const data = createCabinet();
    expect(placementIssue(data, 'top', 33)).toContain('Lampenunterkante');
    expect(placementIssue(data, 'middle', 35)).toContain('Fach');
    expect(placementIssue(data, 'bottom', 34)).toBeUndefined();
  });
});

describe('Beleuchtungsstärke am Blatt', () => {
  it('rechnet nur innerhalb passender Messpunkte und erkennt eine geänderte Lampenanordnung', () => {
    const data = createCabinet();
    setCalibration(data, 'top', [{ distanceCm: 30, lux: 2000 }, { distanceCm: 10, lux: 6000 }]);
    expect(plantLight(data, young)).toMatchObject({ distanceCm: 20, lux: 4000, source: 'estimated' });
    expect(plantLight(data, { ...young, heightCm: 27 })).toMatchObject({ distanceCm: 5, missing: expect.stringContaining('fehlt') });
    expect(plantLight(data, { ...young, heightCm: 27 }).lux).toBeUndefined();
    data.lamps['lamp-1'].heightCm = 27;
    expect(plantLight(data, young)).toMatchObject({ distanceCm: 15, points: [] });
    expect(plantLight(data, young).lux).toBeUndefined();
  });

  it('speichert Messwerte je Exemplar und nur für Ort, Höhe und Beleuchtung der Messung', () => {
    const data = createCabinet();
    let specimen = recordLux(data, young, 5600);
    const sameSpecies = { ...young, id: 'andere-monstera' };
    expect(plantLight(data, specimen)).toMatchObject({ distanceCm: 20, lux: 5600, source: 'measured' });
    expect(plantLight(data, sameSpecies).lux).toBeUndefined();
    specimen = { ...specimen, shelf: 'middle' };
    expect(plantLight(data, specimen).lux).toBeUndefined();
    specimen = recordLux(data, specimen, 4300);
    expect(plantLight(data, specimen)).toMatchObject({ lux: 4300, source: 'measured' });
    expect(plantLight(data, { ...specimen, heightCm: 18 }).lux).toBeUndefined();
    const returned = { ...specimen, shelf: 'top' as const };
    expect(plantLight(data, returned).lux).toBe(5600);
    expect(plantLight(data, recordLux(data, returned, undefined)).lux).toBeUndefined();
    data.lamps['lamp-1'].heightCm = 33;
    expect(plantLight(data, returned).lux).toBeUndefined();
  });

  it('berechnet den Abstand auch unter Glasböden und bewertet den Luxwert', () => {
    const data = createCabinet();
    expect(plantLight(data, mature).distanceCm).toBe(72);
    expect([undefined, 100, 5000, 20000].map((lux) => assessLight(lux, PROFILES.monstera.targetLux)))
      .toEqual(['unknown', 'low', 'target', 'high']);
  });
});

describe('Vitrinendatei', () => {
  it('übernimmt alte Sicherungen mit offenen Stellplätzen und gleicht die bisherigen Standardfächer an', () => {
    const data = createCabinet();
    const shelves = { top: { heightCm: 34, capacity: 3 }, middle: { heightCm: 32, capacity: 3 }, bottom: { heightCm: 34, capacity: 3 } };
    const legacy = { ...data, shelves };
    const archived = recordLux(legacy, { ...young, shelf: 'middle' }, 4500);
    const restored = checkCabinet({ ...legacy, plants: [archived] });
    expect(Object.values(restored.shelves)).toEqual(Array.from({ length: 3 }, () => ({ heightCm: 34 })));
    expect(restored.plants[0].measurements).toEqual(archived.measurements);
  });

  it('speichert zwei getrennte Monsteras, Werte, Notizen und Einstellungen und liest sie neu ein', () => {
    const data = createCabinet();
    data.plants.push(recordLux(data, { ...young, name: 'Mila', notes: 'Feuchte geprüft' }, 4200), mature);
    setCalibration(data, 'top', [{ distanceCm: 10, lux: 5000 }]);
    let stored: string | null = null;
    vi.stubGlobal('window', { localStorage: {
      getItem: () => stored,
      setItem: (_key: string, value: string) => { stored = value; },
    } });
    saveCabinet(data);
    expect(readCabinet()).toEqual(data);
    expect(parseCabinet(stored!)).toEqual(data);
  });

  it('verwirft ungültige Importe vollständig und lässt zuvor gespeicherte Daten stehen', () => {
    const data = createCabinet();
    data.plants.push(young);
    const setItem = vi.fn();
    vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify(data), setItem } });
    expect(() => parseCabinet('{')).toThrow('kein gültiges JSON');
    expect(() => checkCabinet({ ...data, version: 2 })).toThrow('Dateiversion');
    expect(() => saveCabinet({ ...data, plants: [young, young] })).toThrow('Pflanzen-ID');
    expect(() => checkCabinet({ ...data, plants: [{ ...young, species: 'rose' }] })).toThrow('Pflanzenart');
    expect(() => checkCabinet({ ...data, plants: [{ ...young, heightCm: 45 }] })).toThrow('Fach');
    expect(() => checkCabinet({ ...data, plants: [{ ...young, measurements: [{ siteKey: 'falsch', lux: -100 }] }] })).toThrow('Position');
    expect(setItem).not.toHaveBeenCalled();
    expect(readCabinet()).toEqual(data);
  });

  it('erkennt Lampen ausserhalb des Fachs und nicht eindeutige Messpunkte', () => {
    const data = createCabinet();
    expect(() => checkCabinet({ ...data, lamps: { ...data.lamps, 'lamp-1': { shelf: 'top', heightCm: 50 } } })).toThrow('Lampenunterkante');
    setCalibration(data, 'top', [{ distanceCm: 15, lux: 3500 }, { distanceCm: 15, lux: 3400 }]);
    expect(() => checkCabinet(data)).toThrow('Doppelte Einträge');
  });

  it('übernimmt Pflanzen und historische Werte aus der bisherigen Vitrine mit zwei Lampen', () => {
    const data = createCabinet();
    const oldSite = JSON.stringify([JSON.stringify(['middle', 32, [['lamp-2', 30]]]), 12]);
    const archived = { ...young, shelf: 'middle', notes: 'Altbestand', measurements: [{ siteKey: oldSite, lux: 3000 }] };
    const restored = checkCabinet({ ...data, lamps: { ...data.lamps, 'lamp-2': { shelf: 'middle', heightCm: 30 } }, plants: [archived] });
    expect(Object.keys(restored.lamps)).toEqual(['lamp-1']);
    expect(restored.plants[0]).toMatchObject(archived);
    expect(plantLight(restored, restored.plants[0]).lux).toBeUndefined();
  });
});
