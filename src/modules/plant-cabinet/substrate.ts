export const potShapes = { cylinder: 'Rund, gerade', frustum: 'Rund, konisch', square: 'Quadratisch, gerade' } as const;
export const wateringSystems = {
  classic: 'Klassischer Pflanzentopf', wick: 'Selbstbewässerungstopf mit Docht', semihydro: 'Semi-Hydro-System',
  mineral: 'Mineralisches Substrat', nursery: 'Jungpflanzen- oder Anzuchttopf',
} as const;
export type WateringSystem = keyof typeof wateringSystems;
export type SubstrateGroup = 'aroid' | 'moisture' | 'epiphyte' | 'succulent' | 'standard';

export interface PotGeometry {
  shape: keyof typeof potShapes;
  widthCm: number;
  heightCm: number;
  bottomWidthCm?: number;
  freeboardCm?: number;
  rootBallLitres?: number;
  potCount: number;
}

export function potVolume(input: PotGeometry) {
  const { shape, widthCm, heightCm, bottomWidthCm, freeboardCm = 0, rootBallLitres = 0, potCount } = input;
  if (![widthCm, heightCm, freeboardCm, rootBallLitres].every(Number.isFinite) || widthCm <= 0 || heightCm <= 0
    || freeboardCm < 0 || freeboardCm >= heightCm || rootBallLitres < 0 || !Number.isSafeInteger(potCount) || potCount < 1) return;
  const bottom = shape === 'frustum' ? bottomWidthCm ?? widthCm : widthCm;
  if (!Number.isFinite(bottom) || bottom <= 0 || bottom > widthCm) return;
  const fillHeight = heightCm - freeboardCm;
  const upper = bottom + (widthCm - bottom) * fillHeight / heightCm;
  const fillLitres = shape === 'square' ? widthCm ** 2 * fillHeight / 1000 : Math.PI * fillHeight * (bottom ** 2 + bottom * upper + upper ** 2) / 12000;
  const litresPerPot = fillLitres - rootBallLitres;
  const totalLitres = litresPerPot * potCount;
  if (!Number.isFinite(totalLitres) || litresPerPot < 0) return;
  return { litresPerPot, totalLitres };
}

export const substrateComponents = {
  soil: { label: 'Torffreie Pflanzenerde', role: 'Hält etwas Wasser und liefert je nach Produkt Startnährstoffe.', color: 'var(--chart-static)' },
  coir: { label: 'Kokosfasern', role: 'Nimmt Wasser auf und verteilt es. Auf gewaschene Ware achten.', color: 'var(--chart-pipe)' },
  bark: { label: 'Pinien- oder Orchideenrinde', role: 'Grobe Körnung hält Luftporen offen.', color: 'var(--chart-dynamic)' },
  perlite: { label: 'Perlite', role: 'Lockert die Mischung und erhöht den Luftanteil.', color: 'var(--chart-fittings)' },
  pumice: { label: 'Bims', role: 'Poröses Mineral mit Luftporen und moderatem Wasserspeicher.', color: 'var(--chart-head)' },
  lava: { label: 'Lavagranulat', role: 'Stabilisiert die Struktur und verbessert bei grober Körnung den Abfluss.', color: 'var(--chart-point)' },
  clay: { label: 'Blähton', role: 'Dauerhaftes, luftiges Stützmedium für Reservoirsysteme.', color: 'var(--chart-discharge)' },
  vermiculite: { label: 'Vermiculite', role: 'Speichert Wasser, besonders in feinkörnigen Anzuchtmischungen.', color: 'var(--chart-suction)' },
  sphagnum: { label: 'Sphagnum-Moos', role: 'Speichert Wasser zwischen groben Partikeln. Locker einarbeiten.', color: 'var(--chart-soll)' },
} as const;

type Component = keyof typeof substrateComponents;
type Recipe = readonly (readonly [Component, number])[];
const recipes: Record<WateringSystem, Record<SubstrateGroup, Recipe>> = {
  classic: {
    aroid: [['soil', 25], ['coir', 15], ['bark', 30], ['perlite', 20], ['pumice', 10]],
    moisture: [['soil', 40], ['coir', 30], ['perlite', 20], ['bark', 10]],
    epiphyte: [['bark', 65], ['pumice', 20], ['sphagnum', 15]],
    succulent: [['soil', 25], ['pumice', 35], ['lava', 25], ['perlite', 15]],
    standard: [['soil', 50], ['coir', 15], ['bark', 15], ['perlite', 20]],
  },
  wick: {
    aroid: [['coir', 45], ['perlite', 30], ['pumice', 15], ['bark', 10]],
    moisture: [['coir', 55], ['perlite', 25], ['vermiculite', 10], ['pumice', 10]],
    epiphyte: [['bark', 40], ['coir', 25], ['pumice', 25], ['perlite', 10]],
    succulent: [['pumice', 50], ['lava', 25], ['perlite', 15], ['coir', 10]],
    standard: [['coir', 45], ['perlite', 25], ['soil', 15], ['pumice', 15]],
  },
  semihydro: {
    aroid: [['clay', 60], ['pumice', 30], ['lava', 10]],
    moisture: [['clay', 45], ['pumice', 40], ['lava', 15]],
    epiphyte: [['clay', 75], ['pumice', 15], ['lava', 10]],
    succulent: [['clay', 55], ['lava', 35], ['pumice', 10]],
    standard: [['clay', 65], ['pumice', 25], ['lava', 10]],
  },
  mineral: {
    aroid: [['pumice', 50], ['lava', 25], ['clay', 15], ['perlite', 10]],
    moisture: [['pumice', 55], ['lava', 25], ['vermiculite', 15], ['clay', 5]],
    epiphyte: [['pumice', 45], ['clay', 35], ['lava', 20]],
    succulent: [['pumice', 40], ['lava', 45], ['perlite', 15]],
    standard: [['pumice', 55], ['lava', 30], ['perlite', 15]],
  },
  nursery: {
    aroid: [['coir', 45], ['perlite', 30], ['bark', 15], ['vermiculite', 10]],
    moisture: [['coir', 50], ['perlite', 25], ['vermiculite', 20], ['soil', 5]],
    epiphyte: [['bark', 50], ['sphagnum', 25], ['perlite', 25]],
    succulent: [['pumice', 45], ['perlite', 30], ['coir', 15], ['soil', 10]],
    standard: [['coir', 45], ['perlite', 30], ['vermiculite', 15], ['soil', 10]],
  },
};

const systemNotes: Record<WateringSystem, string> = {
  classic: 'Für einen Topf mit Abzugslöchern. Lass überschüssiges Wasser abfliessen und prüfe vor dem Nachgiessen die Feuchte.',
  wick: 'Feinere Anteile unterstützen den kapillaren Wassertransport. Halte einen Luftspalt zwischen Wasser und Pflanztopf und prüfe die Feuchte auch bei gefülltem Reservoir.',
  semihydro: 'Die Mineralkörner stützen die Pflanze und halten Luftporen offen. Passe Wasserstand und Nährlösung an das System an. Prüfe die Wurzeln während der Umstellung.',
  mineral: 'Die Körnung steuert Luftdurchlässigkeit und Wasserhaltevermögen. Stelle die Nährstoffversorgung passend zum gewählten System sicher.',
  nursery: 'Kleinere Körnung gibt jungen Wurzeln Kontakt. Gleichmässig feucht halten und ausreichend belüften.',
};

export const substrateSources = [
  { label: 'NC State Extension · Komponenten und Luftporen', url: 'https://content.ces.ncsu.edu/extension-gardener-handbook/18-plants-grown-in-containers' },
  { label: 'Washington State University Extension · Zimmerpflanzen und Dochtbewässerung', url: 'https://extension.wsu.edu/pnw-gardeners-handbook/chapter-14-houseplants/' },
  { label: 'RHS · Zimmerpflanzenpflege', url: 'https://www.rhs.org.uk/plants/types/houseplants/growing-guide' },
] as const;

export function substrateMix(group: SubstrateGroup, system: WateringSystem, litres: number) {
  if (!Number.isFinite(litres) || litres < 0) return;
  const components = recipes[system][group].map(([id, percent]) => ({ id, ...substrateComponents[id], percent, litres: litres * (percent / 100) }));
  const caution = (system === 'wick' || system === 'semihydro') && (group === 'epiphyte' || group === 'succulent');
  const guidance = caution ? 'Eingeschränkt geeignet. Bei nässeempfindlichen Wurzeln ist ein luftig drainierter Topf die einfachere Ausgangslösung.' : undefined;
  return { components, note: systemNotes[system], guidance };
}
