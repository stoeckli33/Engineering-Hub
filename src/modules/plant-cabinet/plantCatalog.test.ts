import { describe, expect, it, vi } from 'vitest';
import { parsePlantCatalogRecords } from './plantCatalogStorage';
import { gbifPlantProvider, searchPlantOnline } from './plantOnlineProviders';
import { getPlantProfile, hasPlantProfile, plantProfiles, searchPlantProfiles, SEEDED_PLANT_COUNT } from './profiles';

const backupRecord = { id: 'catalog-own-1', name: 'Private Auswahl', scientificName: 'Hoya curtisii', quality: 'unknown', sources: [], version: 1 };

describe('Pflanzendatenbank', () => {
  it('erhält die bestehenden Kennungen und bietet recherchierte neue Datensätze', () => {
    expect(hasPlantProfile('monstera')).toBe(true);
    expect(hasPlantProfile('pothos-marble-queen')).toBe(true);
    expect(hasPlantProfile('constructor')).toBe(false);
    expect(SEEDED_PLANT_COUNT).toBe(51);
    expect(new Set(plantProfiles().map(({ id }) => id)).size).toBe(SEEDED_PLANT_COUNT);
    expect(plantProfiles().every(({ sources, researchedAt }) => sources.length > 0 && researchedAt)).toBe(true);
  });

  it('findet Gattung, botanischen Namen, Synonyme und alternative Schreibweisen', () => {
    expect(searchPlantProfiles('Calathea orbifolia')[0].id).toBe('goeppertia-orbifolia');
    expect(searchPlantProfiles('FREYDYK variegata')[0].id).toBe('alocasia-frydek-variegata');
    expect(searchPlantProfiles('Monstera Devil-Monster')[0].id).toBe('monstera-devil-monster');
    expect(searchPlantProfiles('BulbaSaur')[0].id).toBe('monstera-bulbasaur');
    expect(searchPlantProfiles('monstera Thai Con')[0].id).toBe('monstera-thai-constellation');
    expect(searchPlantProfiles('Pfauen Korbmarante')[0].id).toBe('goeppertia-makoyana');
    expect(searchPlantProfiles('Pink Princess')[0].id).toBe('philodendron-pink-princess');
  });

  it('lässt spezifische Lichtwerte bei unsicher identifizierten Handelslinien offen', () => {
    expect(getPlantProfile('monstera-devil-monster')).toMatchObject({ scientificName: 'Monstera sp.', lightRequirements: { quality: 'unknown' } });
    expect(getPlantProfile('monstera-bulbasaur').lightRequirements?.ppfd).toBeUndefined();
    expect(getPlantProfile('monstera-thai-constellation').lightRequirements?.quality).toBe('estimated');
    expect(getPlantProfile('catalog-missing')).toMatchObject({ quality: 'unknown', name: 'Unbekannte Pflanze' });
  });

  it('liest nur plausible versionierte Katalogeinträge und bewahrt Quellen, Rechte und Einzelwerte', () => {
    const source = { label: 'Eigene Beobachtung', url: 'https://example.org/', kind: 'user' };
    const measured = { ...backupRecord, sources: [source], exportable: true, climate: { quality: 'estimated', temperatureC: [15, 22, 27] } };
    expect(parsePlantCatalogRecords([measured])?.[0]).toMatchObject(measured);
    expect(parsePlantCatalogRecords([backupRecord])?.[0].exportable).toBe(false);
    expect(parsePlantCatalogRecords([backupRecord, backupRecord])).toBeUndefined();
    expect(parsePlantCatalogRecords([{ ...backupRecord, id: 'monstera' }])).toBeUndefined();
    expect(parsePlantCatalogRecords([{ ...backupRecord, version: 2 }])).toBeUndefined();
    expect(parsePlantCatalogRecords([{ ...backupRecord, lightRequirements: { quality: 'evidenced', ppfd: [10, Infinity, 80] } }])).toBeUndefined();
    expect(parsePlantCatalogRecords([{ ...backupRecord, climate: { quality: 'evidenced', humidityPercent: [40, 60, 101] } }])).toBeUndefined();
    expect(parsePlantCatalogRecords([{ ...backupRecord, sources: [{ ...source, url: 'javascript:void(0)' }] }])).toBeUndefined();
    expect(parsePlantCatalogRecords([{ ...backupRecord, researchedAt: '2026-02-29' }])).toBeUndefined();
  });
});

describe('Online-Erweiterung', () => {
  it('verknüpft eine tatsächliche GBIF-Synonymstruktur mit der akzeptierten Pflanzenart', async () => {
    const synonym = { key: 10, nubKey: 10, speciesKey: 11, kingdom: 'Plantae', canonicalName: 'Genus synonymum', genus: 'Hoya',
      scientificName: 'Genus synonymum X.', species: 'Hoya curtisii', rank: 'SPECIES', status: 'SYNONYM' };
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => [synonym, { ...synonym, key: 20, nubKey: 20, kingdom: 'Animalia' }] });
    vi.stubGlobal('fetch', fetch);
    try {
      const records = await gbifPlantProvider.search('Genus synonymum');
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({ id: 'catalog-gbif-11', scientificName: 'Hoya curtisii', aliases: ['Genus synonymum', 'Genus synonymum X.'], exportable: true });
      expect(records[0].sources[1]).toMatchObject({ license: 'CC BY 4.0', url: 'https://doi.org/10.15468/39omei' });
      expect(parsePlantCatalogRecords(records)).toHaveLength(1);
      expect(fetch.mock.calls[0][0].searchParams.has('key')).toBe(false);
    } finally { vi.unstubAllGlobals(); }
  });

  it('überspringt vorhandene Arten und macht den Offline-Status sichtbar', async () => {
    const search = vi.fn().mockResolvedValue([{ ...backupRecord, scientificName: 'Monstera deliciosa' }, backupRecord]);
    const provider = { name: 'Test', search };
    vi.stubGlobal('navigator', { onLine: true });
    try {
      expect(await searchPlantOnline('Hoya curtisii', undefined, provider)).toEqual([backupRecord]);
      vi.stubGlobal('navigator', { onLine: false });
      await expect(searchPlantOnline('Hoya curtisii', undefined, provider)).rejects.toThrow('Internetverbindung');
      expect(search).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
  });
});
