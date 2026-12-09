import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { completeCare, createCare, careTasks } from './careCalendar';
import { createCabinet, type Plant } from './model';
import { parsePlantBackup, preparePlantGuideData, stringifyPlantBackup, writePlantGuideData, type PlantGuideData } from './plantBackup';
import type { PlantCatalogRecord } from './plantCatalogTypes';
import { PlantPrintReport } from './PlantPrintReport';
import { buildPlantReport } from './plantReport';
import { createPlantWorkbook } from './plantWorkbook';

const date = new Date('2026-12-09T13:00:00Z');
const monstera: Plant = { id: 'eins', species: 'monstera', name: '=Monstera & Freunde', stage: 'young', heightCm: 20, shelf: 'top', position: 0.2, measurements: [] };
const catalogEntry: PlantCatalogRecord = { id: 'catalog-export-test', name: 'Prüfpflanze', quality: 'unknown', version: 1, sources: [], exportable: true };

function snapshot(): PlantGuideData {
  const cabinet = { ...createCabinet(), plants: [monstera] };
  const care = createCare('2026-12-09');
  return { cabinet, catalog: [catalogEntry], care };
}

function zipEntries(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const terminus = bytes.length - 22;
  expect(view.getUint32(terminus, true)).toBe(0x06054b50);
  const count = view.getUint16(terminus + 10, true);
  const directorySize = view.getUint32(terminus + 12, true);
  let entry = view.getUint32(terminus + 16, true);
  expect(entry + directorySize).toBe(terminus);
  const entries = new Map<string, string>();
  for (let index = 0; index < count; index++) {
    expect(view.getUint32(entry, true)).toBe(0x02014b50);
    const local = view.getUint32(entry + 42, true);
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    expect(view.getUint32(local + 14, true)).toBe(view.getUint32(entry + 16, true));
    const nameLength = view.getUint16(entry + 28, true);
    const name = decoder.decode(bytes.subarray(entry + 46, entry + 46 + nameLength));
    const start = local + 30 + nameLength;
    entries.set(name, decoder.decode(bytes.subarray(start, start + view.getUint32(local + 18, true))));
    entry += 46 + nameLength;
  }
  return entries;
}

describe('Sicherung des Pflanzen-Guides', () => {
  it('rundet die gesamte Vitrine, den lokalen Katalog, Pflege und Sortenfarben zurück', () => {
    const current = snapshot();
    const care = completeCare(current.care, careTasks(current.care, current.cabinet.plants, '2026-12-09')[0],
      '2026-12-09', 'c941a117-2b6f-412f-a744-37074a5a0471');
    const backup = stringifyPlantBackup({ ...current, care, catalog: [...current.catalog, { ...catalogEntry, id: 'catalog-local', exportable: false },
      { ...catalogEntry, id: 'catalog-no-permission', exportable: undefined }] }, date);
    const restored = parsePlantBackup(backup);
    expect(restored).toMatchObject({ format: 'engineering-hub-plants', cabinet: current.cabinet, catalog: [catalogEntry], care });
    expect(JSON.parse(backup).colours.monstera).toMatch(/^#[0-9a-f]{6}$/);
    expect(backup).not.toContain('catalog-local');
    expect(backup).not.toContain('catalog-no-permission');
    expect(backup).not.toContain('session');
  });

  it('erkennt beschädigte Dateien, unbekannte Versionen und doppelte IDs', () => {
    const original = JSON.parse(stringifyPlantBackup(snapshot(), date));
    expect(() => parsePlantBackup('{falsch')).toThrow('kein gültiges JSON');
    expect(() => parsePlantBackup(JSON.stringify({ ...original, version: 99 }))).toThrow('Version');
    expect(() => parsePlantBackup(JSON.stringify({ ...original, cabinet: { ...original.cabinet, plants: [monstera, monstera] } }))).toThrow('Doppelte');
    expect(() => parsePlantBackup(JSON.stringify({ ...original, care: { ...original.care, history: [{}] } }))).toThrow('Pflegekalender');
    expect(() => parsePlantBackup(JSON.stringify({ ...original, colours: { monstera: 'red;fill:black' } }))).toThrow('Sortenfarben');
  });

  it('übernimmt alte Vitrinendateien, ergänzt neue Exemplare und erhält vorhandene Einstellungen', () => {
    const current = snapshot();
    const other = { ...monstera, id: 'zwei', name: 'Monstera 02', shelf: 'middle' as const };
    const cabinet = { ...current.cabinet, defaultFootprintCm: 17, plants: [{ ...monstera, name: 'Alter Name' }, other] };
    const incoming = parsePlantBackup(JSON.stringify(cabinet));
    const merged = preparePlantGuideData(current, incoming, 'merge');
    expect(merged.cabinet.plants).toEqual([monstera, other]);
    expect(merged.cabinet.defaultFootprintCm).toBeUndefined();
    expect(preparePlantGuideData(current, incoming, 'replace')).toMatchObject({ ...current, cabinet });
  });

  it('kombiniert Messreihen derselben Leuchte und erhält bestehende Messwerte', () => {
    const base = snapshot();
    const active = base.cabinet.lamps['lamp-1'];
    const current = { ...base, cabinet: { ...base.cabinet, lamps: { ...base.cabinet.lamps, 'lamp-1': {
      ...active, ppfdPoints: [{ distanceCm: 10, ppfd: 100 }],
    } } } };
    const incoming = { format: 'cabinet' as const, cabinet: { ...base.cabinet, lamps: { ...base.cabinet.lamps, 'lamp-1': {
      ...active, ppfdPoints: [{ distanceCm: 10, ppfd: 200 }, { distanceCm: 20, ppfd: 50 }],
    } } } };
    const merged = preparePlantGuideData(current, incoming, 'merge');
    expect(merged.cabinet.lamps['lamp-1'].ppfdPoints).toEqual([{ distanceCm: 10, ppfd: 100 }, { distanceCm: 20, ppfd: 50 }]);
  });

  it('stellt bereits gespeicherte Bereiche wieder her, falls ein späterer Schreibvorgang scheitert', async () => {
    const current = snapshot();
    const next = { ...current, catalog: [], care: { ...current.care, startedOn: '2026-12-10' }, cabinet: { ...current.cabinet, plants: [] } };
    let data = current;
    await expect(writePlantGuideData(current, next, {
      cabinet: () => { throw new Error('Quota'); },
      catalog: (catalog) => { data = { ...data, catalog }; },
      care: (care) => { data = { ...data, care }; },
    })).rejects.toThrow('wiederhergestellt');
    expect(data).toEqual(current);
  });
});

describe('Druckbericht und Excel-Datei', () => {
  it('enthält sieben echte Arbeitsblätter mit Filter, Zahlen und maskierten Texteingaben', () => {
    const report = buildPlantReport(snapshot(), date);
    const entries = zipEntries(createPlantWorkbook(report.sheets));
    const workbook = entries.get('xl/workbook.xml')!;
    for (const sheet of ['Pflanzenübersicht', 'Pflanzeneigenschaften', 'Lichtberechnung', 'Vitrineneinstellungen', 'Pflegekalender', 'Pflegehistorie', 'Quellen']) {
      expect(workbook).toContain(`name="${sheet}"`);
    }
    expect(entries.has('xl/worksheets/sheet7.xml')).toBe(true);
    expect(entries.get('xl/worksheets/sheet1.xml')).toContain('<autoFilter ref="A1:G2"/>');
    expect(entries.get('xl/worksheets/sheet1.xml')).toContain('<c r="D2"><v>20</v></c>');
    expect(entries.get('xl/worksheets/sheet1.xml')).toContain('=Monstera &amp; Freunde');
    expect(entries.get('xl/worksheets/sheet1.xml')).not.toContain('<f>');
  });

  it('zeigt in der druckbaren Ansicht Konfiguration, Ziele, Pflege und Quellen', () => {
    const report = renderToStaticMarkup(<PlantPrintReport report={buildPlantReport(snapshot(), date)} />);
    expect(report).toContain('Pflanzenübersicht und Lichtversorgung');
    expect(report).toContain('Offene Pflegeaufgaben');
    expect(report).toContain('Vitrinenkonfiguration');
    expect(report).toContain('Ziel-DLI');
    expect(report).toContain('Secret Jardin');
    expect(report).toContain('=Monstera &amp; Freunde');
  });
});
