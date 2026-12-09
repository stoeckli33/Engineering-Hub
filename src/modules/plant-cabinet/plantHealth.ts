interface Source { name: string; url: string }

const lightSource = { name: 'University of Minnesota Extension · Licht', url: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/lighting-for-indoor-plants' };
const waterSource = { name: 'University of Minnesota Extension · Bewässerung', url: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/watering-houseplants' };
const diagnosisSource = { name: 'University of Maryland Extension · Symptome', url: 'https://extension.umd.edu/resource/diagnose-indoor-plant-problems' };
const saltsSource = { name: 'University of Maryland Extension · Salzablagerungen', url: 'https://www.extension.umd.edu/resource/watering-indoor-plants' };
const climateSource = { name: 'RHS · Zimmerpflanzenpflege', url: 'https://www.rhs.org.uk/plants/types/houseplants/growing-guide' };

export const symptoms = {
  yellow: 'Gelbe Blätter', tips: 'Braune Blattspitzen', spots: 'Braune Flecken', curl: 'Eingerollte Blätter', hanging: 'Hängende Blätter',
  stagnant: 'Wachstum stagniert', small: 'Kleine neue Blätter', elongated: 'Lange Blattstiele oder Triebe', variegation: 'Panaschierung verändert sich',
  rot: 'Weiche, dunkle oder faulende Wurzeln', mould: 'Sichtbarer Schimmel', pests: 'Sichtbare Schädlinge',
} as const;
export type PlantSymptom = keyof typeof symptoms;
type Indication = ['Lichtangebot' | 'DLI' | 'Luftfeuchte' | 'Temperatur' | 'Luftbewegung', 'low' | 'high'];

interface Rule {
  id: string;
  title: string;
  urgency: 'high' | 'normal' | 'low';
  signs: Partial<Record<PlantSymptom, number>>;
  conditions?: Indication[];
  explanation: string;
  checks: string;
  actions: string;
  source: Source;
}

const rules: readonly Rule[] = [
  { id: 'light-low', title: 'Zu wenig Licht', urgency: 'normal', signs: { elongated: 4, small: 3, variegation: 3, stagnant: 2, yellow: 1 },
    conditions: [['Lichtangebot', 'low'], ['DLI', 'low']], explanation: 'Bei zu wenig Licht können neue Blätter kleiner bleiben und Triebe sich strecken. Panaschierung hängt zusätzlich von der Sorte und vom einzelnen Trieb ab.',
    checks: 'Beobachte das neue Wachstum und prüfe PPFD an der Blattoberkante sowie die Beleuchtungsdauer.',
    actions: 'Erhöhe die Lichtmenge schrittweise und beobachte neue Blätter.', source: lightSource },
  { id: 'light-high', title: 'Lichtstress', urgency: 'normal', signs: { spots: 3, curl: 2, tips: 2, variegation: 1 },
    conditions: [['Lichtangebot', 'high'], ['DLI', 'high']], explanation: 'Zu starkes Licht kann exponierte Blattflächen aufhellen oder austrocknen. Ein einseitiges Muster spricht für die Lichtquelle als Ursache.',
    checks: 'Vergleiche beleuchtete und geschützte Blattseiten. Prüfe Abstand und Beleuchtungsdauer.',
    actions: 'Vergrössere den Lampenabstand oder verkürze die Beleuchtung schrittweise.', source: climateSource },
  { id: 'water-high', title: 'Zu nasses Substrat', urgency: 'normal', signs: { yellow: 3, hanging: 2, rot: 4, mould: 3, stagnant: 1 },
    explanation: 'Dauerhaft nasses Substrat kann die Sauerstoffversorgung der Wurzeln einschränken.',
    checks: 'Prüfe Topfgewicht, Feuchte im tieferen Substrat, Abzugslöcher und Wasser im Übertopf.',
    actions: 'Lass überschüssiges Wasser ablaufen und richte die nächste Bewässerung nach dem Substratzustand.', source: waterSource },
  { id: 'water-low', title: 'Wassermangel', urgency: 'normal', signs: { hanging: 3, curl: 3, tips: 2, stagnant: 1 },
    explanation: 'Trockener Wurzelballen kann zu erschlafften oder eingerollten Blättern führen. Auch geschädigte Wurzeln können welken.',
    checks: 'Prüfe das Topfgewicht und die Feuchte im Wurzelballen, bevor du giesst.',
    actions: 'Wenn der Ballen tatsächlich trocken ist, durchfeuchte ihn gleichmässig und lass überschüssiges Wasser ablaufen.', source: waterSource },
  { id: 'roots', title: 'Wurzelschaden oder Fäule', urgency: 'high', signs: { rot: 9, hanging: 2, yellow: 2, mould: 1 },
    explanation: 'Weiche, dunkle Wurzeln zusammen mit Welken bei feuchtem Substrat sprechen für einen Wurzelschaden.',
    checks: 'Kontrolliere den Wurzelballen, Geruch und Abfluss. Festes Gewebe und verfärbte, weiche Wurzeln getrennt beurteilen.',
    actions: 'Behebe stehende Nässe zeitnah und separiere eine sichtbar faulende Pflanze während der Kontrolle.', source: diagnosisSource },
  { id: 'humidity-low', title: 'Zu trockene Luft', urgency: 'low', signs: { tips: 3, curl: 2, hanging: 1 },
    conditions: [['Luftfeuchte', 'low']], explanation: 'Trockene Luft erhöht die Verdunstung und kann Blattspitzen schädigen.',
    checks: 'Miss die relative Luftfeuchte in Blatthöhe und prüfe, ob warme Zugluft direkt auf die Pflanze trifft.',
    actions: 'Passe die Luftfeuchtigkeit langsam an den Zielbereich an und erhalte die Luftbewegung.', source: climateSource },
  { id: 'humidity-high', title: 'Feuchte Blätter oder wenig Luftbewegung', urgency: 'normal', signs: { mould: 5, spots: 2 },
    conditions: [['Luftfeuchte', 'high'], ['Luftbewegung', 'low']], explanation: 'Anhaltende Blattnässe, dichte Bestände und stehende Luft begünstigen manche Pilzkrankheiten.',
    checks: 'Prüfe Kondenswasser, Blattnässe, Abstände zwischen Pflanzen und die Lüftung der Etage.',
    actions: 'Entferne abgestorbenes Material, schaffe Abstand und verbessere die sanfte Luftzirkulation.', source: diagnosisSource },
  { id: 'temperature', title: 'Temperaturstress', urgency: 'normal', signs: { hanging: 1, curl: 2, spots: 1, yellow: 1, stagnant: 2 },
    conditions: [['Temperatur', 'low'], ['Temperatur', 'high']], explanation: 'Temperaturen ausserhalb des Zielbereichs können Wachstum und Wasseraufnahme beeinträchtigen.',
    checks: 'Prüfe Tag- und Nachtwerte in Blatthöhe und beobachte Zugluft oder aufgeheizte Stellen.',
    actions: 'Wähle eine Etage mit gleichmässigerer Temperatur und vermeide abrupte Änderungen.', source: climateSource },
  { id: 'nutrition-low', title: 'Nährstoffversorgung prüfen', urgency: 'low', signs: { yellow: 2, small: 2, stagnant: 2 },
    explanation: 'Nährstoffmangel ist eine Möglichkeit bei schwachem Wachstum und Verfärbungen. Licht, Wurzeln und Wachstumsphase beeinflussen dasselbe Erscheinungsbild.',
    checks: 'Prüfe, welche Blätter betroffen sind, wann zuletzt gedüngt wurde und ob die Pflanze aktiv wächst.',
    actions: 'Dünge bei gesundem Wurzelballen und aktivem Wachstum nach Produktangabe.', source: climateSource },
  { id: 'nutrition-high', title: 'Salzansammlung durch Dünger oder Wasser', urgency: 'normal', signs: { tips: 3, stagnant: 2, hanging: 1, rot: 1 },
    explanation: 'Überschüssige Salze können Blattspitzen und Wurzeln schädigen.',
    checks: 'Suche nach hellen Krusten am Topfrand, prüfe die Düngermenge und berücksichtige die Wasserhärte.',
    actions: 'Pausiere zusätzliche Düngung während der Kontrolle. Lass Wasser beim Durchspülen vollständig abfliessen.', source: saltsSource },
  { id: 'pests', title: 'Schädlingsbefall', urgency: 'high', signs: { pests: 10, spots: 2, curl: 1, small: 1, yellow: 1 },
    explanation: 'Saugsymptome können punktförmige Aufhellungen, Flecken oder verformte Triebspitzen verursachen.',
    checks: 'Untersuche Blattunterseiten, Blattachseln und Neutriebe mit einer Lupe auf Tiere, Gespinste oder klebrige Stellen.',
    actions: 'Separiere eine sichtbar befallene Pflanze, kontrolliere Nachbarpflanzen und bestimme den Schädling vor einer Behandlung.', source: diagnosisSource },
];

export interface HealthEnvironment {
  ppfd?: number;
  ppfdRange?: readonly [number, number, number];
  dli?: number;
  dliRange?: readonly [number, number];
  temperatureC?: number;
  temperatureRangeC?: readonly [number, number, number];
  humidityPercent?: number;
  humidityRangePercent?: readonly [number, number, number];
  airflow?: 'low' | 'moderate' | 'high';
}

function compare(value: number | undefined, band?: readonly number[]) {
  const min = band?.[0];
  const max = band?.at(-1);
  if (value === undefined || !Number.isFinite(value) || min === undefined || max === undefined || !Number.isFinite(min) || !Number.isFinite(max) || min > max) return undefined;
  return value < min ? 'low' : value > max ? 'high' : 'target';
}

export function assessPlantHealth(selected: readonly PlantSymptom[], env: HealthEnvironment) {
  const observed = new Set(selected);
  const conditions = {
    Lichtangebot: compare(env.ppfd, env.ppfdRange), DLI: compare(env.dli, env.dliRange),
    Luftfeuchte: compare(env.humidityPercent, env.humidityRangePercent), Temperatur: compare(env.temperatureC, env.temperatureRangeC),
    Luftbewegung: env.airflow,
  };

  return rules.flatMap((rule) => {
    const symptomScore = [...observed].reduce((score, symptom) => score + (rule.signs[symptom] ?? 0), 0);
    if (!symptomScore) return [];
    const supported = (rule.conditions ?? []).filter(([parameter, direction]) => conditions[parameter] === direction);
    // PPFD and DLI often arise from the same reading and count as a single environmental finding.
    const distinct = new Set(supported.map(([parameter]) => parameter === 'DLI' ? 'Lichtangebot' : parameter));
    const evidence = supported.map(([parameter, direction]) => `${parameter} ${direction === 'low' ? 'unter' : 'über'} dem empfohlenen Bereich`);
    const urgency = rule.urgency === 'high' && symptomScore < 7 ? 'normal' as const : rule.urgency;
    return [{ ...rule, urgency, evidence, score: symptomScore + distinct.size * 4 }];
  }).sort((a, b) => b.score - a.score);
}
