export const ksbSelectingPumps = {
  title: 'KSB, Auslegung von Kreiselpumpen, 5. Auflage (2005)',
  url: 'https://files.vogel.de/vogelonline/vogelonline/companyfiles/11257.pdf',
} as const;

// Näherungswerte in µm, von der logarithmischen Skala in Tabelle 3 abgelesen.
const rows = [
  ['steel-seamless-mill', 'Stahl', 'Neu, nahtlos, Walzhaut', 20, 60],
  ['steel-seamless-pickled', 'Stahl', 'Neu, nahtlos, gebeizt', 28, 38],
  ['steel-seamless-zinc', 'Stahl', 'Neu, nahtlos, verzinkt', 100, 160],
  ['steel-welded-mill', 'Stahl', 'Neu, längsgeschweisst, Walzhaut', 50, 110],
  ['steel-welded-bitumen', 'Stahl', 'Neu, längsgeschweisst, bitumiert', 45, 60],
  ['steel-welded-galvanised', 'Stahl', 'Neu, längsgeschweisst, galvanisiert', 8, 11],
  ['steel-welded-cement', 'Stahl', 'Neu, längsgeschweisst, zementiert', 20, 26],
  ['steel-riveted', 'Stahl', 'Genietet', 1000, 10000],
  ['steel-rusted', 'Stahl', 'Alt, mässig verrostet', 100, 200],
  ['steel-scaled-light', 'Stahl', 'Alt, leicht verkrustet', 200, 400],
  ['steel-scaled-heavy', 'Stahl', 'Alt, stark verkrustet', 400, 4200],
  ['steel-cleaned', 'Stahl', 'Alt, nach Reinigung', 150, 200],
  ['asbestos-cement', 'Asbestzement', 'Neu', 28, 100],
  ['clay', 'Ton (Drainage)', 'Neu', 200, 700],
  ['concrete-plain', 'Beton', 'Neu, roh', 1000, 2900],
  ['concrete-smooth', 'Beton', 'Neu, mit Glattstrich', 300, 720],
  ['concrete-spun', 'Schleuderbeton', 'Neu, roh', 200, 700],
  ['concrete-spun-smooth', 'Schleuderbeton', 'Neu, mit Glattstrich', 100, 165],
  ['concrete-reinforced', 'Stahlbeton', 'Neu, mit Glattstrich', 100, 165],
  ['concrete-old', 'Beton', 'Alt, mit Glattstrich', 200, 290],
  ['metal-drawn', 'Metall', 'Blankgezogen', 1, 2],
  ['glass-plastic', 'Glas, Kunststoff', 'Glatte Rohroberfläche', 1, 2],
  ['rubber', 'Gummischlauch', 'Neu, nicht versprödet', 1.2, 1.7],
  ['wood-new', 'Holz', 'Neu', 200, 1000],
  ['wood-used', 'Holz', 'Nach langem Wasserbetrieb', 200, 290],
  ['masonry', 'Mauerwerk', 'Innenwand', 1400, 2000],
] as const;

export const pipeRoughnessCatalog = rows.map(([id, material, condition, minMicrometres, maxMicrometres]) => ({
  id, material, condition, minMicrometres, maxMicrometres, defaultMicrometres: maxMicrometres, page: 20, table: 3,
}));
