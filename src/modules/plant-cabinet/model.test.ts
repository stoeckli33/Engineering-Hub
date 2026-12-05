import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCabinet, evaluatePlacement, lightLayoutKey, placementCapacity, plantLight, recordLux,
  type CabinetData, type LightPoint, type Plant, type ShelfId } from './model';
import { checkCabinet, parseCabinet, readCabinet, saveCabinet } from './persistence';
import { PROFILES } from './profiles';

const young: Plant = { id: 'monstera-young', species: 'monstera', stage: 'young', shelf: 'top', heightCm: 17, measurements: [] };
const mature: Plant = { id: 'monstera-mature', species: 'monstera', stage: 'mature', shelf: 'bottom', heightCm: 46, measurements: [] };

function setCalibration(data: CabinetData, shelf: ShelfId, points: LightPoint[]) {
  data.shelves[shelf].calibration = { layoutKey: lightLayoutKey(data, shelf), points };
}

afterEach(() => vi.unstubAllGlobals());

describe('Platzierung in der Vitrine', () => {
  it('bevorzugt von passenden Etagen zuerst die mit mehr freien Plätzen', () => {
    const data = createCabinet();
    data.shelves.middle.capacity = 4;
    const [minimum, maximum] = PROFILES.monstera.targetLux;
    const readings = [{ distanceCm: 10, lux: maximum }, { distanceCm: 30, lux: minimum }];
    setCalibration(data, 'top', readings);
    setCalibration(data, 'middle', readings);
    expect(evaluatePlacement(data, young)).toMatchObject({ kind: 'auto', shelf: 'middle' });
    data.plants = [{ ...young, shelf: 'middle' }];
    expect(evaluatePlacement(data, young)).toMatchObject({ kind: 'auto', shelf: 'top' });
  });

  it('bietet bei fehlender Höhe oder unbelegter Beleuchtungsstärke Etagen zur manuellen Wahl', () => {
    const data = createCabinet();
    expect(evaluatePlacement(data, { ...young, heightCm: undefined })).toMatchObject({
      kind: 'manual', options: [
        { shelf: 'top', status: 'unknown', reason: expect.stringContaining('Pflanzenhöhe') },
        { shelf: 'middle', status: 'unknown' },
        { shelf: 'bottom', status: 'unknown', reason: expect.stringContaining('keine Lampe') },
      ],
    });
    setCalibration(data, 'middle', [{ distanceCm: 25, lux: 0 }]);
    expect(evaluatePlacement(data, young).options[1]).toMatchObject({ status: 'unfit', reason: expect.stringContaining('Geschätzt 0 lx') });
  });

  it('meldet volle Fächer und fehlende Höhe bis zur Lampe mit konkretem Grund', () => {
    const data = createCabinet();
    data.shelves.bottom.capacity = 1;
    data.plants.push(mature);
    expect(evaluatePlacement(data, { ...mature, heightCm: 43 })).toMatchObject({
      kind: 'none', options: [
        { shelf: 'top', status: 'unfit', reason: expect.stringContaining('Fach') },
        { shelf: 'middle', status: 'unfit', reason: expect.stringContaining('Lampenunterkante') },
        { shelf: 'bottom', status: 'unfit', reason: expect.stringContaining('Kein freier Stellplatz') },
      ],
    });
    expect(placementCapacity(data, 'bottom', mature.heightCm)).toMatchObject({ free: 0 });
    expect(placementCapacity(data, 'bottom', mature.heightCm, mature.id)).toEqual({ free: 1 });
  });
});

describe('Beleuchtungsstärke am Blatt', () => {
  it('rechnet nur innerhalb passender Messpunkte und erkennt eine geänderte Lampenanordnung', () => {
    const data = createCabinet();
    setCalibration(data, 'top', [{ distanceCm: 30, lux: 2000 }, { distanceCm: 10, lux: 6000 }]);
    expect(plantLight(data, young)).toMatchObject({ distanceCm: 20, lux: 4000, source: 'estimated' });
    expect(plantLight(data, { ...young, heightCm: 32 })).toMatchObject({ distanceCm: 5, missing: expect.stringContaining('fehlt') });
    expect(plantLight(data, { ...young, heightCm: 32 }).lux).toBeUndefined();
    data.lamps['lamp-2'] = { shelf: 'top', heightCm: 32 };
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
    data.lamps['lamp-1'].heightCm = 38;
    expect(plantLight(data, returned).lux).toBeUndefined();
  });
});

describe('Vitrinendatei', () => {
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
});
