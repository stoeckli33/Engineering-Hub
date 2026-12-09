import { PLANT_CATALOG_VERSION, type PlantCare, type PlantCatalogRecord, type PlantLightRequirements, type PlantSource, type TargetRange } from './plantCatalogTypes';

const researchedAt = '2026-12-09';
const rhs = (label: string, path: string): PlantSource => ({ label: `RHS · ${label}`, url: `https://www.rhs.org.uk/plants/${path}`, kind: 'horticulture' });
const nc = (label: string, slug: string): PlantSource => ({ label: `NC State Extension · ${label}`, url: `https://plants.ces.ncsu.edu/plants/${slug}/`, kind: 'extension' });
const specialist = (label: string, url: string): PlantSource => ({ label, url, kind: 'specialist' });

const indoorLight: PlantSource = { label: 'University of Minnesota Extension · Beleuchtung von Zimmerpflanzen', url: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/lighting-for-indoor-plants', kind: 'extension' };
const monsteraBotany: PlantSource = { label: 'Kew Science · Monstera deliciosa', url: 'https://powo.science.kew.org/taxon/87478-1', kind: 'botanical' };
const alocasiaBotany: PlantSource = { label: 'Kew Science · Alocasia micholitziana', url: 'https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:84208-1/general-information', kind: 'botanical' };
const monsteraCare = rhs('Monstera', 'swiss-cheese-plants/how-to-grow-swiss-cheese-plants');
const philodendronCare = rhs('Philodendron', 'philodendron/growing-guide');
const alocasiaCare = rhs('Alocasia', 'alocasia/growing-guide');
const pothosCare = rhs('Efeutute', 'epipremnum/growing-guide');
const calatheaCare = rhs('Korbmaranten', 'calathea/growing-guide');
const anthuriumCare = rhs('Anthurium', 'anthuriums/how-to-grow-anthuriums');
const peperomiaCare = rhs('Peperomia', 'peperomia/how-to-grow-peperomia');
const aroids = rhs('Tropische Aronstabgewächse', 'types/houseplants/monsteras-and-more');
const rareNames = specialist('Variegated · Handelsnamen bei Monstera', 'https://variegated.co/tissue-culture/monstera/');

function lightEstimate(min: number, optimum: number, max: number, sensitivity?: string): PlantLightRequirements {
  const hours = [10, 12] as const;
  return { ppfd: [min, optimum, max], dli: [Math.round(min * hours[0] * 0.036) / 10, Math.round(max * hours[1] * 0.036) / 10], hours,
    quality: 'estimated', origin: 'Planungsbereich für die Vitrine aus qualitativer Lichtempfehlung und allgemeinen Zimmerpflanzen-Kategorien. Kein artspezifischer Messwert.', sensitivity };
}

const indirect = lightEstimate(45, 85, 150, 'Vor unfiltrierter starker Sonne schützen.');
const filtered = lightEstimate(30, 65, 105, 'Langsam an höhere Lichtstärken gewöhnen.');
const bright = lightEstimate(65, 115, 180, 'Helles, gefiltertes Licht. Helle Blattpartien auf Stress kontrollieren.');
const low = lightEstimate(25, 55, 90);
const irritant = 'Enthält reizende Calciumoxalatkristalle. Von Kindern und Haustieren fernhalten.';

const aroid: PlantCare = { substrateGroup: 'aroid', moisture: 'moderate', drying: 'Oberfläche antrocknen lassen.',
  substrate: 'Lockere Mischung mit groben Strukturanteilen und etwas Feuchtepuffer.', drainage: 'Abzugslöcher offen halten und Überschuss abgiessen.',
  fertilising: 'Im aktiven Wachstum massvoll nach Herstellerangabe düngen.', repotting: 'Bei dicht durchwurzeltem Topf eine kleine Topfgrösse weitergehen.',
  pests: ['Spinnmilben', 'Thripse', 'Wollläuse'], mistakes: ['Staunässe', 'Pralle Sonne'], toxicity: irritant, quality: 'derived' };
const humid: PlantCare = { substrateGroup: 'moisture', moisture: 'even', drying: 'Leicht feucht und luftig halten.',
  substrate: 'Feuchtespeichernde Mischung mit gutem Luftanteil.', drainage: 'Überschuss ablaufen lassen.',
  pests: ['Spinnmilben'], mistakes: ['Austrocknen', 'Dauerhaft nasses Substrat'], quality: 'derived' };
const epiphyte: PlantCare = { substrateGroup: 'epiphyte', moisture: 'moderate', substrate: 'Luftige grobe Rinde, angepasst an die Wurzeln.',
  drainage: 'Viel Luft an die Wurzeln lassen und überschüssiges Wasser abgiessen.', mistakes: ['Verdichtetes Substrat', 'Wasserstau'], quality: 'derived' };
const succulent: PlantCare = { substrateGroup: 'succulent', moisture: 'dry', drying: 'Zwischen den Wassergaben antrocknen lassen.',
  substrate: 'Offene Mischung mit mineralischen Strukturanteilen.', mistakes: ['Lange Nässe'], quality: 'derived' };

function estimatedClimate(temperatureC: TargetRange, humidityPercent?: TargetRange) {
  return { temperatureC, humidityPercent, circulation: 'Sanfte Luftbewegung, ohne direkten kalten Luftstrom.', quality: 'estimated' as const,
    origin: 'Vitrinen-Planungsbereich aus der qualitativen Kulturangabe. Relative Feuchte ist eine Schätzung.' };
}

type Seed = Omit<PlantCatalogRecord, 'version' | 'researchedAt' | 'quality'> & { quality?: PlantCatalogRecord['quality'] };

function seed(record: Seed): PlantCatalogRecord {
  return { ...record, sources: record.lightRequirements?.ppfd ? [...record.sources, indoorLight] : record.sources,
    version: PLANT_CATALOG_VERSION, researchedAt, quality: record.quality ?? 'evidenced' };
}

const monsteraBase = { sourceProfile: 'monstera', genus: 'Monstera', growthForm: 'Kletternd', climbingSupport: true,
  cabinetFit: 'Für Jungpflanzen geeignet. Grössere Blätter und Triebe brauchen zunehmend Platz.', care: aroid, lightRequirements: indirect } as const;
const alocasiaBase = { sourceProfile: 'alocasia', genus: 'Alocasia', growthForm: 'Aufrechte Blätter',
  cabinetFit: 'Jungpflanzen eignen sich bei warmer Umgebung und Luftbewegung.', lightRequirements: indirect,
  climate: estimatedClimate([16, 23, 28], [50, 65, 80]), care: { ...aroid, moisture: 'even' as const, drying: 'Oberfläche leicht antrocknen lassen.' } } as const;
const philoBase = { sourceProfile: 'philodendron-heartleaf', genus: 'Philodendron', growthForm: 'Kletternd', climbingSupport: true,
  cabinetFit: 'Für Jungpflanzen mit ausreichend Höhe für die Triebe.', lightRequirements: indirect, care: aroid } as const;
const pothosBase = { sourceProfile: 'pothos', genus: 'Epipremnum', speciesName: 'aureum', growthForm: 'Hängend oder kletternd', climbingSupport: true,
  lightRequirements: filtered, care: aroid, cabinetFit: 'Gut bei regelmässigem Leiten oder Kürzen der Triebe.' } as const;

function trade(name: string, id: string, aliases: readonly string[], tradeSource: PlantSource, options: { identification?: string; note?: string; knownParent?: boolean } = {}): PlantCatalogRecord {
  return seed({ id, name: `Monstera «${name}»`, shortName: name, genus: 'Monstera', cultivar: name, aliases, sourceProfile: 'monstera-variegata',
    scientificName: options.knownParent ? 'Monstera deliciosa' : 'Monstera sp.', speciesName: options.knownParent ? 'deliciosa' : undefined,
    quality: 'derived', variegation: options.note, light: 'Gefiltertes, indirektes Licht nach Pflegepraxis für panaschierte Monstera.',
    lightRequirements: { quality: 'unknown', origin: 'Keine belastbaren Messdaten zur benannten Handelslinie.' },
    identification: options.identification ?? 'Handelsbezeichnung. Angaben der Anbieter belegen keine eigene botanische Art oder eine eindeutig rückverfolgbare Zuchtlinie.',
    growthForm: 'Kletternd', climbingSupport: true, cabinetFit: 'Für kleine Exemplare mit Luftbewegung und ausreichend Höhe.', care: aroid,
    sources: [tradeSource, ...(tradeSource.url === rareNames.url ? [] : [rareNames]), monsteraCare, monsteraBotany] });
}

function species(id: string, name: string, scientificName: string, source: PlantSource, options: Omit<Partial<Seed>, 'sources'> & { extraSources?: PlantSource[] } = {}) {
  const [genus, speciesName] = scientificName.split(' ');
  const { extraSources, ...info } = options;
  return seed({ id, name, scientificName, genus, speciesName, ...info, sources: [source, ...(extraSources ?? [])] });
}

export const SEED_PLANTS: readonly PlantCatalogRecord[] = [
  seed({ ...monsteraBase, id: 'monstera', name: 'Monstera deliciosa', scientificName: 'Monstera deliciosa', speciesName: 'deliciosa', aliases: ['Fensterblatt', 'Swiss cheese plant', 'Monstera borsigiana'],
    growth: 'Zügig bei passenden Bedingungen', climate: estimatedClimate([16, 23, 28]), sources: [monsteraBotany, monsteraCare] }),
  seed({ ...monsteraBase, id: 'monstera-adansonii', sourceProfile: 'monstera-adansonii', name: 'Monstera adansonii', scientificName: 'Monstera adansonii', speciesName: 'adansonii', aliases: ['Monkey Mask', 'Schweizer Käsepflanze'],
    lightRequirements: filtered, sources: [nc('Monstera adansonii', 'monstera-adansonii'), monsteraCare] }),
  seed({ ...monsteraBase, id: 'monstera-variegata', sourceProfile: 'monstera-variegata', name: 'Monstera deliciosa «Variegata»', scientificName: 'Monstera deliciosa', speciesName: 'deliciosa', cultivar: 'Variegata',
    aliases: ['Panaschiertes Fensterblatt'], quality: 'derived', variegation: 'Weiss oder cremefarben. Sammelbezeichnung im Handel.', lightRequirements: bright,
    identification: 'Bestehende Sammelbezeichnung für eine panaschierte Monstera. Die genaue Linie kann ohne Herkunftsnachweis offen bleiben.', sources: [monsteraCare, monsteraBotany, rareNames] }),
  seed({ ...monsteraBase, id: 'monstera-thai-constellation', sourceProfile: 'monstera-variegata', name: 'Monstera «Thai Constellation»', scientificName: 'Monstera deliciosa', speciesName: 'deliciosa', cultivar: 'Thai Constellation',
    aliases: ['Thai Con', 'Thai-Konstellation', 'Monstera deliciosa Thai Constellation'], variegation: 'Cremefarbene Flecken und Sprenkel.', lightRequirements: bright,
    climate: estimatedClimate([18, 24, 28], [50, 65, 75]), sources: [rhs('Thai Constellation', '520520/monstera-deliciosa-thai-constellation-v/details'), monsteraBotany] }),
  trade('Devil Monster', 'monstera-devil-monster', ['Devil-Monster', 'DevilMonstera'], specialist('JungleBotanics · Devil Monster', 'https://junglebotanics.co.uk/pages/monstera-devil-monster-uk'),
    { note: 'Anbieter beschreiben gelblich-grüne Panaschierung mit uneinheitlichen Mustern.' }),
  trade('Bulbasaur', 'monstera-bulbasaur', ['Bulba Saur', 'Bulbasaur Monstera', 'Monstera deliciosa Bulbasaur'], specialist('Grow Tropicals · Bulbasaur', 'https://growtropicals.com/products/monstera-deliciosa-bulbasaur'),
    { knownParent: true, note: 'Im Handel als grünlich-cremefarbene Gewebekultur-Linie angeboten.', identification: 'Unter Monstera deliciosa angeboten. Die Handelsbezeichnung belegt keine einheitlich dokumentierte Zuchtlinie.' }),
  trade('Albo Variegata', 'monstera-albo', ['Albo', 'Albo-Variegata', 'Monstera borsigiana Albo', 'Monstera Albo Variegata'], rareNames,
    { knownParent: true, note: 'Weisse, häufig sektoral ausgeprägte Panaschierung.' }),
  trade('Aurea', 'monstera-aurea', ['Aurea Variegata', 'Yellow Variegata', 'Monstera Yellow'], rareNames,
    { knownParent: true, note: 'Häufige Handelsangabe für gelbliche Panaschierung. Einzelne Linien können verschieden aussehen.' }),
  trade('Mint', 'monstera-mint', ['Mint Monstera', 'Monstera Mint Variegata'], rareNames,
    { note: 'Mintfarbene Zeichnung. Die Handelsbezeichnung wird für mehr als eine Linie verwendet.' }),
  trade('White Monster', 'monstera-white-monster', ['Kunzo White Monster', 'White-Monster'], specialist('Rare Plant Fairy · Kunzo Lineage', 'https://www.rareplantfairy.com/collections/kunzo-lineage'),
    { knownParent: true, identification: 'Unter Monstera deliciosa gehandelt. Ein Bezug zur Kunzo-Linie erfordert dokumentierte Herkunft.', note: 'Stark aufgehellte junge Blätter werden im Handel für einzelne Linien beschrieben.' }),
  seed({ ...alocasiaBase, id: 'alocasia', name: 'Alocasia', scientificName: 'Alocasia spp.', aliases: ['Elefantenohr', 'Pfeilblatt'], sources: [alocasiaCare] }),
  seed({ ...alocasiaBase, id: 'alocasia-polly', sourceProfile: 'alocasia-polly', name: 'Alocasia «Polly»', scientificName: 'Alocasia × amazonica', cultivar: 'Polly',
    aliases: ['Alocasia Amazonica Polly', 'Afrikanische Maske'], sources: [aroids, alocasiaCare] }),
  seed({ ...alocasiaBase, id: 'alocasia-black-velvet', sourceProfile: 'alocasia-black-velvet', name: 'Alocasia «Black Velvet»', scientificName: 'Alocasia reginula', speciesName: 'reginula', cultivar: 'Black Velvet',
    aliases: ['Schwarzes Samt-Pfeilblatt'], quality: 'derived', cabinetFit: 'Kompakte Wuchsform.', sources: [alocasiaCare] }),
  seed({ ...alocasiaBase, id: 'alocasia-zebrina', sourceProfile: 'alocasia-zebrina', name: 'Alocasia zebrina', scientificName: 'Alocasia zebrina', speciesName: 'zebrina',
    aliases: ['Zebra-Pfeilblatt'], quality: 'derived', cabinetFit: 'Nur kleine Exemplare. Blattstiele können weit aufragen.', sources: [alocasiaCare] }),
  seed({ ...alocasiaBase, id: 'alocasia-frydek', name: 'Alocasia micholitziana «Frydek»', scientificName: 'Alocasia micholitziana', speciesName: 'micholitziana', cultivar: 'Frydek', quality: 'derived',
    aliases: ['Green Velvet', 'Frydek Grün'], identification: 'Frydek wird im Handel auch für grüne Pflanzen der Art verwendet. Der hier getrennte panaschierte Eintrag folgt der RHS-Bezeichnung Freydyk.', sources: [alocasiaBotany, alocasiaCare] }),
  seed({ ...alocasiaBase, id: 'alocasia-frydek-variegata', sourceProfile: 'alocasia-black-velvet', name: 'Alocasia «Frydek Variegata»', scientificName: 'Alocasia micholitziana', speciesName: 'micholitziana', cultivar: 'Freydyk',
    aliases: ['Frydek Variegated', 'Freydyk Variegata', 'Alocasia micholitziana Freydyk', 'Frydek albo'], variegation: 'Cremeweiss bis grün fleckig.', lightRequirements: bright,
    identification: 'RHS führt die panaschierte Auswahl unter der Schreibweise «Freydyk».', sources: [rhs('Alocasia Freydyk', '522537/alocasia-micholitziana-freydyk-v/details'), alocasiaBotany, alocasiaCare] }),
  seed({ ...philoBase, id: 'philodendron-heartleaf', name: 'Philodendron hederaceum', scientificName: 'Philodendron hederaceum', speciesName: 'hederaceum', aliases: ['Herzblatt-Philodendron', 'Philodendron scandens'], lightRequirements: filtered, sources: [philodendronCare] }),
  seed({ ...philoBase, id: 'philodendron-brasil', sourceProfile: 'philodendron-brasil', name: 'Philodendron «Brasil»', scientificName: 'Philodendron hederaceum', speciesName: 'hederaceum', cultivar: 'Brasil', aliases: ['Brazil Philodendron'],
    variegation: 'Gelbgrüner Mittelstreifen.', quality: 'derived', sources: [philodendronCare] }),
  seed({ ...philoBase, id: 'philodendron-imperial-red', sourceProfile: 'philodendron-imperial-red', name: 'Philodendron «Imperial Red»', scientificName: 'Philodendron', cultivar: 'Imperial Red',
    growthForm: 'Selbstständig aufrechte Rosette', climbingSupport: false, quality: 'derived', sources: [philodendronCare] }),
  seed({ ...philoBase, id: 'philodendron-pink-princess', name: 'Philodendron «Pink Princess»', scientificName: 'Philodendron', cultivar: 'Pink Princess', aliases: ['PPP', 'Philodendron erubescens Pink Princess'],
    variegation: 'Rosa Blattpartien.', lightRequirements: bright, identification: 'RHS führt den Kultivarnamen auf Gattungsebene.', sources: [rhs('Pink Princess', '272080/philodendron-pink-princess-v/details'), philodendronCare] }),
  ...['White Wizard', 'White Princess'].map((name) => seed({ ...philoBase, id: `philodendron-${name.toLowerCase().replace(' ', '-')}`, name: `Philodendron «${name}»`, scientificName: 'Philodendron', cultivar: name,
    aliases: [`Philodendron erubescens ${name}`], quality: 'derived', variegation: 'Weisse Blattpartien.', lightRequirements: { quality: 'unknown', origin: 'Kulturhinweise auf Gattungsebene. Keine belastbaren Lichtmesswerte für die Handelslinie.' },
    identification: 'Gärtnerische Handelsbezeichnung ohne eindeutige botanische Stammart in den Fachquellen.', sources: [
      specialist(`Grow Tropicals · ${name}`, `https://growtropicals.com/products/philodendron-${name.toLowerCase().replace(' ', '-')}`),
      philodendronCare, nc('Philodendron erubescens', 'philodendron-erubescens'),
    ] })),
  seed({ ...pothosBase, id: 'pothos', name: 'Goldene Efeutute', scientificName: 'Epipremnum aureum', aliases: ['Pothos', 'Goldranke'], sources: [pothosCare] }),
  seed({ ...pothosBase, id: 'pothos-marble-queen', sourceProfile: 'pothos-marble-queen', name: 'Efeutute «Marble Queen»', scientificName: 'Epipremnum aureum', cultivar: 'Marble Queen', aliases: ['Pothos Marble Queen'],
    variegation: 'Grün-cremefarben marmoriert.', lightRequirements: indirect, quality: 'derived', sources: [pothosCare] }),
  seed({ ...pothosBase, id: 'pothos-neon', sourceProfile: 'pothos-neon', name: 'Efeutute «Neon»', scientificName: 'Epipremnum aureum', cultivar: 'Neon', aliases: ['Neon Pothos'], sources: [aroids, pothosCare] }),
  species('anthurium-andraeanum', 'Flamingoblume', 'Anthurium andraeanum', nc('Anthurium andraeanum', 'anthurium-andraeanum'), {
    sourceProfile: 'philodendron-imperial-red', aliases: ['Anthurium', 'Lackblume'], lightRequirements: indirect, growthForm: 'Aufrechter Horst', climate: estimatedClimate([18, 23, 30], [50, 65, 80]),
    watering: 'Mit weichem Wasser giessen, wenn das Substrat leicht angetrocknet ist.', humidity: 'Erhöhte Luftfeuchte.', care: { ...aroid, substrateGroup: 'epiphyte' }, extraSources: [anthuriumCare] }),
  species('anthurium-crystallinum', 'Kristall-Anthurium', 'Anthurium crystallinum', anthuriumCare, {
    sourceProfile: 'alocasia-black-velvet', aliases: ['Crystal Anthurium'], lightRequirements: filtered, growthForm: 'Aufrecht mit samtenen Blättern.', climate: estimatedClimate([18, 24, 29], [55, 72, 85]),
    care: { ...aroid, substrateGroup: 'epiphyte', moisture: 'even' }, cabinetFit: 'Blätter brauchen seitlichen Raum und gute Luftbewegung.', extraSources: [aroids] }),
  species('syngonium-podophyllum', 'Purpurtute', 'Syngonium podophyllum', nc('Syngonium podophyllum', 'syngonium-podophyllum'), {
    sourceProfile: 'philodendron-heartleaf', aliases: ['Pfeilblatt-Rebe', 'Arrowhead Vine'], lightRequirements: indirect, growthForm: 'Kletternd oder hängend', climbingSupport: true, care: aroid }),
  seed({ id: 'syngonium-neon-robusta', name: 'Purpurtute «Neon Robusta»', scientificName: 'Syngonium podophyllum', genus: 'Syngonium', speciesName: 'podophyllum', cultivar: 'Neon Robusta',
    aliases: ['Pink Syngonium', 'Syngonium Neon'], sourceProfile: 'philodendron-imperial-red', variegation: 'Rosa bis kupferfarbene Blätter.', lightRequirements: indirect, care: aroid,
    growthForm: 'Kletternd', climbingSupport: true, sources: [aroids, nc('Syngonium podophyllum', 'syngonium-podophyllum')] }),
  species('scindapsus-pictus', 'Gefleckte Efeutute', 'Scindapsus pictus', nc('Scindapsus pictus', 'scindapsus-pictus'), {
    sourceProfile: 'pothos-marble-queen', aliases: ['Satin Pothos', 'Silber-Efeutute'], lightRequirements: filtered, growthForm: 'Hängend oder kletternd', climbingSupport: true,
    variegation: 'Silbrig gefleckt.', watering: 'Nach dem Antrocknen giessen und Wasser gut ablaufen lassen.', care: aroid }),
  species('hoya-carnosa', 'Wachsblume', 'Hoya carnosa', nc('Hoya carnosa', 'hoya-carnosa'), {
    sourceProfile: 'philodendron-heartleaf', aliases: ['Porzellanblume', 'Wax Plant'], lightRequirements: bright, growthForm: 'Schlingend oder hängend', climbingSupport: true,
    watering: 'Zwischendurch antrocknen lassen. Seltener giessen, wenn das Wachstum ruht.', care: { ...epiphyte, moisture: 'dry', pests: ['Wollläuse', 'Schildläuse'] } }),
  species('hoya-kerrii', 'Herzblatt-Hoya', 'Hoya kerrii', nc('Hoya kerrii', 'hoya-kerrii'), {
    sourceProfile: 'philodendron-heartleaf', aliases: ['Sweetheart Hoya', 'Herzpflanze'], lightRequirements: bright, climbingSupport: true,
    growthForm: 'Schlingend mit dicken Blättern', tip: 'Ein einzelnes Blatt ohne Stammknoten bildet gewöhnlich keine neuen Triebe.', care: succulent }),
  species('begonia-maculata', 'Forellenbegonie', 'Begonia maculata', rhs('Begonia maculata', '112222/begonia-maculata-c/details'), {
    sourceProfile: 'alocasia-zebrina', aliases: ['Polka Dot Begonia', 'Punktbegonie'], lightRequirements: indirect, growthForm: 'Aufrechte, gegliederte Stängel',
    care: { ...humid, mistakes: ['Schwere, nasse Erde', 'Unbelüftete Vitrine'], pests: ['Wollläuse', 'Thripse'] }, cabinetFit: 'Kleine Exemplare bei Luftbewegung.' }),
  species('begonia-rex', 'Königsbegonie', 'Begonia Rex Cultorum Group', rhs('Begonien als Zimmerpflanzen', 'begonias/houseplants'), {
    sourceProfile: 'alocasia-black-velvet', aliases: ['Rex-Begonie', 'Blattbegonie', 'Begonia rex', 'Rex-cultorum'], lightRequirements: filtered,
    speciesName: undefined, growthForm: 'Bodennah, rhizombildend', cabinetFit: 'Gut bei Luftbewegung und trockener Blattoberfläche.', care: humid }),
  species('goeppertia-orbifolia', 'Rundblättrige Korbmarante', 'Goeppertia orbifolia', nc('Goeppertia orbifolia', 'goeppertia-orbifolia'), {
    sourceProfile: 'alocasia-black-velvet', aliases: ['Calathea orbifolia'], lightRequirements: filtered, growthForm: 'Horstig mit breiten Blättern', climate: estimatedClimate([16, 19, 23], [55, 68, 80]),
    humidity: 'Hohe Luftfeuchte und konstante Temperatur.', care: humid, extraSources: [calatheaCare] }),
  species('goeppertia-makoyana', 'Pfauen-Korbmarante', 'Goeppertia makoyana', nc('Goeppertia makoyana', 'goeppertia-makoyana'), {
    sourceProfile: 'alocasia-black-velvet', aliases: ['Calathea makoyana', 'Pfauenpflanze', 'Peacock Plant'], lightRequirements: filtered, growthForm: 'Horstig',
    climate: estimatedClimate([16, 19, 23], [55, 68, 80]), care: humid, extraSources: [calatheaCare] }),
  species('maranta-leuconeura', 'Pfeilwurz', 'Maranta leuconeura', nc('Maranta leuconeura', 'maranta-leuconeura'), {
    sourceProfile: 'philodendron-heartleaf', aliases: ['Gebetspflanze', 'Prayer Plant'], lightRequirements: filtered, growthForm: 'Niedrig und seitlich ausbreitend',
    humidity: 'Bevorzugt erhöhte Luftfeuchte.', care: humid }),
  species('aglaonema', 'Kolbenfaden', 'Aglaonema', nc('Aglaonema', 'aglaonema'), {
    sourceProfile: 'philodendron-imperial-red', aliases: ['Chinese Evergreen'], lightRequirements: low, growthForm: 'Buschig aufrecht',
    tip: 'Farbigere Sorten brauchen oft etwas mehr gefiltertes Licht.', care: aroid }),
  species('dieffenbachia-seguine', 'Dieffenbachie', 'Dieffenbachia seguine', nc('Dieffenbachia seguine', 'dieffenbachia-seguine'), {
    sourceProfile: 'alocasia', aliases: ['Dumbcane', 'Dumb Cane'], lightRequirements: indirect, growthForm: 'Aufrechter Stängel mit grossen Blättern', care: aroid,
    cabinetFit: 'Kleine Exemplare. Ältere Pflanzen brauchen einen freien Standort.' }),
  species('ficus-elastica', 'Gummibaum', 'Ficus elastica', nc('Ficus elastica', 'ficus-elastica'), {
    sourceProfile: 'philodendron-imperial-red', aliases: ['Rubber Plant'], lightRequirements: bright, growthForm: 'Verholzender aufrechter Strauch',
    cabinetFit: 'Vorwiegend für Jungpflanzen. Wird mit der Zeit zu gross.', care: { moisture: 'moderate', substrateGroup: 'standard', toxicity: 'Milchsaft kann Haut und Schleimhaut reizen.', pests: ['Schildläuse', 'Wollläuse'], quality: 'evidenced' } }),
  species('ficus-lyrata', 'Geigenfeige', 'Ficus lyrata', nc('Ficus lyrata', 'ficus-lyrata'), {
    sourceProfile: 'alocasia', aliases: ['Fiddle-leaf Fig'], lightRequirements: bright, growthForm: 'Aufrechter Baum', cabinetFit: 'In der Vitrine nur vorübergehend als Jungpflanze.',
    care: { moisture: 'moderate', substrateGroup: 'standard', mistakes: ['Vernässung', 'Abrupte Standortwechsel'], toxicity: 'Milchsaft kann reizen.', quality: 'derived' } }),
  species('peperomia-obtusifolia', 'Dickblättriger Zwergpfeffer', 'Peperomia obtusifolia', nc('Peperomia obtusifolia', 'peperomia-obtusifolia'), {
    sourceProfile: 'philodendron-imperial-red', aliases: ['Baby Rubber Plant'], lightRequirements: indirect, cabinetFit: 'Kompakt.', growthForm: 'Buschig, fleischige Blätter', care: succulent, extraSources: [peperomiaCare] }),
  species('peperomia-caperata', 'Runzeliger Zwergpfeffer', 'Peperomia caperata', nc('Peperomia caperata', 'peperomia-caperata'), {
    sourceProfile: 'alocasia-black-velvet', aliases: ['Emerald Ripple'], lightRequirements: filtered, cabinetFit: 'Kompakte Rosette.', growthForm: 'Horstig', care: succulent, extraSources: [peperomiaCare] }),
  species('fittonia-albivenis', 'Mosaikpflanze', 'Fittonia albivenis', nc('Fittonia albivenis', 'fittonia-albivenis'), {
    sourceProfile: 'philodendron-brasil', aliases: ['Fittonie', 'Nerve Plant', 'Jewel Plant'], lightRequirements: filtered, cabinetFit: 'Kompakter Bodendecker für feuchtere Fächer.',
    growthForm: 'Flach ausbreitend', humidity: 'Erhöhte Luftfeuchte.', climate: estimatedClimate([17, 23, 28], [55, 70, 85]), care: humid }),
  species('nephrolepis-exaltata', 'Schwertfarn', 'Nephrolepis exaltata', nc('Nephrolepis exaltata', 'nephrolepis-exaltata'), {
    sourceProfile: 'philodendron-heartleaf', aliases: ['Bostonfarn', 'Boston Fern'], lightRequirements: filtered, growthForm: 'Horstig, überhängende Wedel',
    cabinetFit: 'Jungpflanzen. Ausladende Wedel brauchen Raum.', humidity: 'Feuchte Umgebungsluft und Luftbewegung.', care: humid }),
  species('asplenium-nidus', 'Nestfarn', 'Asplenium nidus', nc('Asplenium nidus', 'asplenium-nidus'), {
    sourceProfile: 'philodendron-imperial-red', aliases: ['Bird’s Nest Fern', 'Vogelnestfarn'], lightRequirements: low, growthForm: 'Breite Rosette',
    tip: 'Giesswasser ins Substrat geben, damit im Rosettenzentrum kein Wasser steht.', humidity: 'Erhöhte Luftfeuchte.', care: { ...humid, substrateGroup: 'epiphyte' } }),
  species('phalaenopsis', 'Schmetterlingsorchidee', 'Phalaenopsis', nc('Phalaenopsis', 'phalaenopsis'), {
    sourceProfile: 'philodendron-imperial-red', aliases: ['Orchidee', 'Moth Orchid', 'Nachtfalterorchidee'], lightRequirements: indirect, growthForm: 'Kurze Blatt- und Luftwurzelrosette',
    cabinetFit: 'Je nach Blütentrieb und Luftzirkulation geeignet.', care: { ...epiphyte, pests: ['Wollläuse', 'Schildläuse'] } }),
  species('spathiphyllum', 'Einblatt', 'Spathiphyllum', nc('Spathiphyllum', 'spathiphyllum'), {
    sourceProfile: 'philodendron-imperial-red', aliases: ['Friedenslilie', 'Peace Lily'], lightRequirements: filtered, growthForm: 'Aufrechter Horst',
    watering: 'Substrat leicht feucht halten. Kein Wasser im Übertopf stehen lassen.', care: { ...aroid, moisture: 'even' } }),
  species('pilea-peperomioides', 'Ufopflanze', 'Pilea peperomioides', nc('Pilea peperomioides', 'pilea-peperomioides'), {
    sourceProfile: 'philodendron-heartleaf', aliases: ['Chinesischer Geldbaum', 'Pfannkuchenpflanze'], lightRequirements: indirect, growthForm: 'Aufrechter Stängel mit runden Blättern', care: { moisture: 'moderate', substrateGroup: 'standard', quality: 'evidenced' } }),
  species('zamioculcas-zamiifolia', 'Glücksfeder', 'Zamioculcas zamiifolia', nc('Zamioculcas zamiifolia', 'zamioculcas-zamiifolia'), {
    sourceProfile: 'philodendron-imperial-red', aliases: ['ZZ Plant', 'Zamioculcas'], lightRequirements: low, growthForm: 'Aufrechte gefiederte Blattstiele',
    cabinetFit: 'Kleine Pflanzen in gut belüfteten, eher trockenen Fächern.', care: { ...succulent, toxicity: irritant } }),
  species('chlorophytum-comosum', 'Grünlilie', 'Chlorophytum comosum', nc('Chlorophytum comosum', 'chlorophytum-comosum'), {
    sourceProfile: 'pothos-neon', aliases: ['Spider Plant', 'Brautschleppe'], lightRequirements: indirect, growthForm: 'Rosette mit langen Ausläufern',
    watering: 'Nach dem Antrocknen giessen. Keine dauerhafte Nässe.', care: { substrateGroup: 'standard', moisture: 'moderate', quality: 'evidenced' } }),
];
