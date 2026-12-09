import { careTasks, careTaskLabel } from './careCalendar';
import { plantPosition } from './cabinetLighting';
import { plantLight, SHELF_IDS, SHELF_WIDTH_CM } from './model';
import type { PlantGuideData } from './plantBackup';
import type { PlantWorkbookSheet } from './plantWorkbook';
import { plantColour } from './placement';
import { DATA_QUALITY } from './plantCatalogTypes';
import { CABINET_SOURCE, getPlantProfile, LAMP_NAME, LAMP_SOURCE, LIGHT_GUIDE, SHELF_LABELS } from './profiles';

const priorityLabels = { high: 'Hoch', normal: 'Normal', low: 'Niedrig' } as const;
const airflowLabels = { low: 'Gering', moderate: 'Mittel', high: 'Hoch' } as const;
const ppfdSources = { 'lux-conversion': 'Aus Lux geschätzt', calibration: 'PPFD-Messreihe', model: 'Modellschätzung' } as const;

const dateFormat = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeZone: 'Europe/Zurich' });
const dateFileFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' });
interface ReportSource { label: string; url: string; license?: string }

export function reportFileDate(date: Date) {
  return dateFileFormat.format(date);
}

export function buildPlantReport(data: PlantGuideData, date = new Date()) {
  const { cabinet, catalog, care } = data;
  const restricted = new Set(catalog.filter((record) => record.exportable !== true).map(({ id }) => id));
  const plants = cabinet.plants.map((plant) => {
    const profile = restricted.has(plant.species) ? undefined : getPlantProfile(plant.species);
    const light = plantLight(cabinet, plant);
    return {
      plant,
      name: plant.name?.trim() || profile?.name || 'Pflanze',
      profile,
      light,
      colour: plantColour(plant.species),
      ppfdTarget: profile?.lightRequirements?.ppfd,
      dliTarget: profile?.lightRequirements?.dli,
      targetQuality: profile?.lightRequirements?.quality,
    };
  });
  const names = new Map(plants.map(({ plant, name }) => [plant.id, name]));
  const restrictedPlants = new Set(cabinet.plants.filter(({ species }) => restricted.has(species)).map(({ id }) => id));
  const tasks = careTasks(care, cabinet.plants, reportFileDate(date));
  const sources: ReportSource[] = [
    { label: 'IKEA · RUDSTA', url: CABINET_SOURCE },
    { label: 'Secret Jardin · Cosmorrow', url: LAMP_SOURCE },
    { label: 'University of Minnesota Extension · Pflanzenbeleuchtung', url: LIGHT_GUIDE },
    ...plants.flatMap<ReportSource>(({ profile }) => profile?.sources.length ? profile.sources : profile?.source ? [profile.source] : []),
  ];
  const uniqueSources = [...new Map(sources.map((source) => [source.url, source])).values()];

  const settings = [
    ...SHELF_IDS.map((id) => {
      const shelf = cabinet.shelves[id];
      return ['Etage', SHELF_LABELS[id], SHELF_WIDTH_CM, shelf.heightCm, undefined, undefined, shelf.temperatureC,
        shelf.humidityPercent, shelf.airflow && airflowLabels[shelf.airflow], shelf.calibration?.points.length] as const;
    }),
    ...Object.entries(cabinet.lamps).flatMap(([id, lamp]) => lamp ? [
      ['Leuchte', `${id === 'lamp-1' ? '1' : '2'} · ${LAMP_NAME}`, undefined, lamp.heightCm, SHELF_LABELS[lamp.shelf],
        lamp.hours, undefined, undefined, undefined, lamp.ppfdPoints?.length] as const,
    ] : []),
  ];

  const sheets: PlantWorkbookSheet[] = [
    {
      name: 'Pflanzenübersicht',
      headers: ['Pflanze', 'Sorte', 'Etage', 'Pflanzenhöhe (cm)', 'Topfhöhe (cm)', 'Position ab links (%)', 'Sortenfarbe'],
      rows: plants.map(({ plant, name, profile, colour }) => [name, profile?.name, SHELF_LABELS[plant.shelf], plant.heightCm, plant.potHeightCm,
        plantPosition(cabinet, plant) * 100, colour]),
    },
    {
      name: 'Pflanzeneigenschaften',
      headers: ['Pflanze', 'Botanischer Name', 'Lichtempfehlung', 'Luftfeuchtigkeit', 'Bewässerung', 'Substrat', 'Düngebedarf', 'Pflegehinweis'],
      rows: plants.map(({ name, profile }) => [name, profile?.scientificName, profile?.light, profile?.humidity, profile?.watering,
        profile?.care?.substrate, profile?.care?.fertilising, profile?.tip]),
    },
    {
      name: 'Lichtberechnung',
      headers: ['Pflanze', 'Abstand (cm)', 'Beleuchtungsstärke (lx)', 'PPFD (µmol/m²/s)', 'DLI (mol/m²/Tag)', 'Quelle', 'Ziel-PPFD min.',
        'Ziel-PPFD optimal', 'Ziel-PPFD max.', 'Ziel-DLI min.', 'Ziel-DLI max.', 'Datenqualität des Lichtziels'],
      rows: plants.map(({ name, light, ppfdTarget, dliTarget, targetQuality }) => [name, light.distanceCm, light.lux, light.ppfd, light.dli,
        light.ppfdSource ? ppfdSources[light.ppfdSource] : light.source === 'measured' ? 'Luxmessung' : 'Offen',
        ppfdTarget?.[0], ppfdTarget?.[1], ppfdTarget?.[2], dliTarget?.[0], dliTarget?.[1], targetQuality && DATA_QUALITY[targetQuality]]),
    },
    {
      name: 'Vitrineneinstellungen',
      headers: ['Art', 'Bezeichnung', 'Breite (cm)', 'Höhe (cm)', 'Etage', 'Beleuchtung (h/Tag)', 'Temperatur (°C)', 'Luftfeuchtigkeit (%)',
        'Luftzirkulation', 'Messpunkte'],
      rows: settings,
    },
    {
      name: 'Pflegekalender',
      headers: ['Pflanze', 'Aufgabe', 'Termin', 'Priorität', 'Intervall (Tage)', 'Hinweis'],
      rows: tasks.map((task) => [task.plantId ? names.get(task.plantId) ?? 'Pflanze' : 'Vitrine', task.label, task.dueOn,
        priorityLabels[task.priority], task.interval, task.plantId && restrictedPlants.has(task.plantId) ? undefined : task.description]),
    },
    {
      name: 'Pflegehistorie',
      headers: ['Pflanze', 'Aufgabe', 'Geplant am', 'Erledigt am'],
      rows: care.history.map((event) => [event.plantId ? names.get(event.plantId) ?? event.plantName ?? 'Pflanze' : 'Vitrine',
        careTaskLabel(event.kind), event.dueOn, event.completedOn]),
    },
    {
      name: 'Quellen',
      headers: ['Quelle', 'URL', 'Lizenzangabe'],
      rows: uniqueSources.map(({ label, url, license }) => [label, url, license]),
    },
  ];

  return { cabinet, plants, tasks, names, settings, sources: uniqueSources, dateLabel: dateFormat.format(date), sheets };
}

export type PlantReport = ReturnType<typeof buildPlantReport>;
