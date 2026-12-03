import type { FormulaGroup } from '../../components/FormulaPanel';

const row = (...parts: string[]) => `<mrow>${parts.join('')}</mrow>`;
const i = (x: string) => `<mi>${x}</mi>`;
const n = (x: number) => `<mn>${x}</mn>`;
const o = (x: string) => `<mo>${x}</mo>`;
const sub = (x: string, y: string) => `<msub>${i(x)}${i(y)}</msub>`;
const square = (x: string) => `<msup>${x}${n(2)}</msup>`;
const fraction = (a: string, b: string) => `<mfrac>${a}${b}</mfrac>`;
const eq = (a: string, b: string) => row(a, o('='), b);
const g2 = row(n(2), i('g'));
const rhog = row(i('ρ'), i('g'));
const z = row(sub('z', 'a'), o('−'), sub('z', 'e'));
const dp = fraction(row(sub('p', 'a'), o('−'), sub('p', 'e')), rhog);
const dv = fraction(row(square(sub('v', 'a')), o('−'), square(sub('v', 'e'))), g2);
const losses = row(o('∑'), sub('H', 'v,i'));
const rho = ['ρ', 'Dichte des Fördermediums', 'kg/m³'] as const;
const g = ['g', 'Erdbeschleunigung (9.81)', 'm/s²'] as const;
const q = ['Q', 'Volumenstrom', 'm³/s'] as const;
const d = ['D', 'Rohrinnendurchmesser', 'm'] as const;
const v = ['v', 'Strömungsgeschwindigkeit', 'm/s'] as const;
const pressure = ['p', 'Statischer Druck', 'Pa'] as const;
const height = ['z', 'Geodätische Höhe am Bezugsort', 'm'] as const;
const viscosity = ['ν', 'Kinematische Viskosität', 'm²/s'] as const;

export const hydraulicFormulas: FormulaGroup[] = [
  { id: 'energy', title: 'Förderhöhe und Energiebilanz', expressions: [
    [eq(sub('H', 'A'), z), row(o('+'), dp), row(o('+'), dv), row(o('+'), losses)],
    eq(sub('H', 'stat'), row(z, o('+'), dp)), eq(sub('H', 'dyn'), row(dv, o('+'), losses)),
    eq(sub('H', 'A'), row(sub('H', 'stat'), o('+'), sub('H', 'dyn'))),
  ], variables: [['Hₐ', 'Anlagenförderhöhe', 'm'], ['Hstat', 'Statischer Förderhöhenanteil', 'm'], ['Hdyn', 'Dynamischer Förderhöhenanteil', 'm'],
    ['zₑ, zₐ', 'Höhe am Eintritt bzw. Austritt', 'm'], ['pₑ, pₐ', 'Statischer Druck am Eintritt bzw. Austritt', 'Pa'],
    ['vₑ, vₐ', 'Geschwindigkeit am Eintritt bzw. Austritt', 'm/s'], ['Hᵥ,ᵢ', 'Verlusthöhe des Elements i', 'm'], rho, g], note: 'Stationäre Strömung eines inkompressiblen Mediums. Die Austrittsgeschwindigkeit geht einmal in die Energiebilanz ein.' },
  { id: 'flow', title: 'Querschnitt und Strömung', expressions: [
    eq(i('A'), fraction(row(i('π'), square(i('D'))), n(4))), eq(i('Q'), row(i('v'), i('A'))),
    eq(i('v'), fraction(i('Q'), i('A'))), eq(i('ṁ'), row(i('ρ'), i('Q'))),
    eq(i('Re'), row(fraction(row(i('v'), i('D')), i('ν')), o('='), fraction(row(i('ρ'), i('v'), i('D')), i('μ')))),
    eq(i('ν'), fraction(i('μ'), i('ρ'))),
  ], variables: [d, ['A', 'Durchströmte Querschnittsfläche', 'm²'], ['π', 'Kreiszahl', '–'], q, v, ['ṁ', 'Massenstrom', 'kg/s'], rho,
    ['μ', 'Dynamische Viskosität', 'Pa·s'], viscosity, ['Re', 'Reynolds-Zahl', '–']], note: 'Die Querschnittsformel gilt für runde Rohre.' },
  { id: 'friction', title: 'Rohrreibung', expressions: [
    eq(i('λ'), fraction(n(64), i('Re'))),
    [eq(fraction(n(1), `<msqrt>${i('λ')}</msqrt>`), row(o('−'), n(2), sub('log', '10'), o('('))),
      fraction(i('k'), row(n(3.7), i('D'))), row(o('+'), fraction(n(2.51), row(i('Re'), `<msqrt>${i('λ')}</msqrt>`)), o(')'))],
    eq(sub('ζ', 'R'), row(i('λ'), fraction(i('L'), i('D')))),
    eq(sub('H', 'v,R'), row(i('λ'), fraction(i('L'), i('D')), fraction(square(i('v')), g2))),
  ], variables: [['λ', 'Darcy-Rohrreibungsbeiwert', '–'], ['Re', 'Reynolds-Zahl', '–'], ['k', 'Absolute Rohrrauheit', 'm'], d,
    ['L', 'Rohrlänge', 'm'], ['ζᵣ', 'Rohrverlustbeiwert', '–'], ['Hᵥ,ᵣ', 'Verlusthöhe durch Rohrreibung', 'm'], v, g],
    note: 'Laminar bis Re = 2320. Colebrook ab Re = 4000. Dazwischen interpoliert das Tool.' },
  { id: 'loss', title: 'Einzelverluste und Druck', expressions: [
    eq(sub('H', 'v,i'), row(sub('N', 'i'), sub('ζ', 'i'), fraction(square(sub('v', 'i')), g2))),
    eq(sub('H', 'v,ges'), losses), eq(sub('Δp', 'v'), row(rhog, sub('H', 'v'))),
    eq(sub('h', 'tot'), row(fraction(i('p'), rhog), o('+'), fraction(square(i('v')), g2), o('+'), i('z'))),
  ], variables: [['Nᵢ', 'Anzahl gleicher Einbauten', '–'], ['ζᵢ', 'Einzelverlustbeiwert', '–'], ['vᵢ', 'Geschwindigkeit am Bezugsquerschnitt', 'm/s'],
    ['Hᵥ,ᵢ', 'Verlusthöhe des Elements i', 'm'], ['Hᵥ,ges', 'Gesamte Verlusthöhe', 'm'], ['Hᵥ', 'Zum Druckverlust gehörende Verlusthöhe', 'm'],
    ['Δpᵥ', 'Druckverlust', 'Pa'], ['hₜₒₜ', 'Totalenergiehöhe', 'm'], pressure, rho, v, height, g] },
  { id: 'curve', title: 'Anlagenkennlinie und Teilströme', expressions: [
    eq(sub('H', 'A'), row(sub('H', 'stat'), o('+'), i('K'), square(i('Q')))),
    eq(i('K'), fraction(sub('H', 'dyn'), square(i('Q')))),
    eq(row(o('∑'), sub('Q', 'ein')), row(o('∑'), sub('Q', 'aus'))),
  ], variables: [['Hₐ', 'Anlagenförderhöhe', 'm'], ['Hstat', 'Statischer Förderhöhenanteil', 'm'], ['Hdyn', 'Dynamischer Förderhöhenanteil', 'm'], q,
    ['K', 'Quadratischer Widerstandskoeffizient', 'm/(m³/s)²'], ['Qein, Qaus', 'Ein- und austretende Teilströme am Knoten', 'm³/s']],
    note: 'K = Hdyn/Q² setzt einen quadratischen dynamischen Anteil und Q > 0 voraus.' },
  { id: 'operating', title: 'Pumpenkennlinie und Betriebspunkt', expressions: [
    eq(sub('H', 'P'), row(i('a'), square(i('Q')), o('+'), i('b'), i('Q'), o('+'), i('c'))),
    eq(row(sub('H', 'P'), o('('), i('Q'), o(')')), row(sub('H', 'A'), o('('), i('Q'), o(')'))),
  ], variables: [['Hₚ', 'Förderhöhe der Pumpe', 'm'], ['Hₐ', 'Förderhöhe der Anlage', 'm'], q,
    ['a', 'Quadratischer Koeffizient der Anpassung', 'm/(m³/s)²'], ['b', 'Linearer Koeffizient der Anpassung', 'm/(m³/s)'], ['c', 'Konstanter Koeffizient der Anpassung', 'm']],
    note: 'Die Kurve wird aus drei bis sechs Stützpunkten angepasst. Die Schnittpunktsuche bleibt im eingegebenen Volumenstrombereich.' },
  { id: 'configuration', title: 'Pumpenschaltungen', expressions: [eq(sub('H', 'ges'), row(sub('H', '1'), o('+'), sub('H', '2'))), eq(sub('Q', 'ges'), row(sub('Q', '1'), o('+'), sub('Q', '2')))],
    variables: [['H₁, H₂', 'Förderhöhen der Pumpen bei gleichem Q', 'm'], ['Hges', 'Förderhöhe der Serienschaltung', 'm'],
      ['Q₁, Q₂', 'Pumpenvolumenströme bei gleicher H', 'm³/s'], ['Qges', 'Volumenstrom der Parallelschaltung', 'm³/s']] },
  { id: 'affinity', title: 'Ähnlichkeitsgesetze', expressions: [eq(i('r'), fraction(sub('n', '2'), sub('n', '1'))), eq(sub('Q', '2'), row(sub('Q', '1'), i('r'))),
    eq(sub('H', '2'), row(sub('H', '1'), square(i('r')))), eq(sub('P', '2'), row(sub('P', '1'), `<msup>${i('r')}${n(3)}</msup>`)),
    eq(sub('H', 'Ähnl'), row(sub('H', '1'), square(row(o('('), fraction(i('Q'), sub('Q', '1')), o(')')))))],
    variables: [['n₁, n₂', 'Ursprüngliche und neue Drehzahl', 'min⁻¹'], ['r', 'Drehzahlverhältnis', '–'], ['Q₁, Q₂', 'Volumenstrom am ähnlichen Punkt', 'm³/s'],
      ['H₁, H₂', 'Förderhöhe am ähnlichen Punkt', 'm'], ['P₁, P₂', 'Leistung am ähnlichen Punkt', 'W'], q, ['H_Ähnl', 'Förderhöhe auf der Ähnlichkeitsparabel', 'm']],
    note: 'Für gleiches Laufrad, gleiche Dichte und näherungsweise gleichen Wirkungsgrad. Der Anlagenbetriebspunkt verschiebt sich abhängig von der Anlagenkennlinie.' },
  { id: 'npsh', title: 'NPSH und Kavitation', expressions: [
    [eq(sub('NPSH', 'A'), fraction(row(sub('p', 'e'), o('−'), sub('p', 'v')), rhog)), row(o('+'), fraction(square(sub('v', 'e')), g2)), row(o('+'), sub('z', 'e'), o('−'), sub('z', 's'), o('−'), sub('H', 'v,s'))],
    [eq(sub('NPSH', 'A'), fraction(row(sub('p', 's'), o('−'), sub('p', 'v')), rhog)), row(o('+'), fraction(square(sub('v', 's')), g2))],
    eq(i('ΔNPSH'), row(sub('NPSH', 'A'), o('−'), sub('NPSH', 'R'))),
    eq(sub('ΔNPSH', '3'), row(sub('NPSH', 'A'), o('−'), sub('NPSH', '3'))),
  ], variables: [['NPSHₐ', 'Verfügbare Netto-Haltedruckhöhe am Saugflansch', 'm'], ['NPSHᵣ', 'Erforderlicher Kennlinienwert der Pumpe beim berechneten Q', 'm'],
    ['ΔNPSH', 'Differenz zwischen verfügbarer und erforderlicher Höhe', 'm'], ['pₑ, pₛ', 'Statischer Absolutdruck am Eintritt bzw. Saugflansch', 'Pa'], ['pᵥ', 'Absoluter Dampfdruck', 'Pa'],
    ['NPSH₃', 'Kennlinienwert bei 3 % Förderhöhenabfall der ersten Stufe', 'm'], ['ΔNPSH₃', 'Abstand des verfügbaren NPSH zur NPSH₃-Schwelle', 'm'],
    ['vₑ, vₛ', 'Geschwindigkeit am Eintritt bzw. Saugflansch', 'm/s'], ['zₑ, zₛ', 'Eintritts- und Saugflanschhöhe', 'm'], ['Hᵥ,ₛ', 'Verluste des Saugstrangs', 'm'], rho, g],
    note: 'Die zweite Gleichung gilt für einen Messpunkt direkt am Saugflansch.' },
  { id: 'pressure', title: 'Statischer Druck und Totalenergie', expressions: [eq(sub('p', 'dyn'), fraction(row(i('ρ'), square(i('v'))), n(2))),
    eq(sub('p', 'abs'), row(rhog, o('('), sub('h', 'tot'), o('−'), i('z'), o(')'), o('−'), sub('p', 'dyn'))),
    eq(sub('p', 'rel'), row(sub('p', 'abs'), o('−'), sub('p', 'atm'))),
    eq(sub('h', 'aus'), row(sub('h', 'ein'), o('−'), sub('H', 'v')))], variables: [
    ['p_dyn', 'Geschwindigkeitsdruck', 'Pa'], ['p_abs', 'Statischer Absolutdruck', 'Pa'], ['p_rel', 'Statischer Relativdruck', 'Pa'], ['p_atm', 'Absoluter Atmosphärendruck', 'Pa'],
    ['hₜₒₜ', 'Absolute Totalenergiehöhe', 'm'], ['h_ein, h_aus', 'Totalenergiehöhe vor bzw. nach dem Rohrabschnitt', 'm'], ['Hᵥ', 'Verlusthöhe des Rohrabschnitts', 'm'], rho, v, height, g] },
  { id: 'impeller', title: 'Geschwindigkeitsdreiecke und Euler', expressions: [eq(i('ω'), row(n(2), i('π'), i('n'))), eq(i('u'), fraction(row(i('ω'), i('D')), n(2))),
    eq(sub('w', 'u'), row(sub('c', 'u'), o('−'), i('u'))), eq(sub('w', 'm'), sub('c', 'm')),
    eq(i('c'), `<msqrt>${row(square(sub('c', 'u')), o('+'), square(sub('c', 'm')))}</msqrt>`), eq(i('w'), `<msqrt>${row(square(sub('w', 'u')), o('+'), square(sub('w', 'm')))}</msqrt>`),
    eq(sub('H', 'Euler'), fraction(row(sub('u', '2'), sub('c', 'u2'), o('−'), sub('u', '1'), sub('c', 'u1')), i('g')))],
    variables: [['u', 'Umfangsgeschwindigkeit des Laufrads', 'm/s'], ['ω', 'Winkelgeschwindigkeit', 'rad/s'], ['n', 'Drehzahl in Umdrehungen pro Sekunde', 's⁻¹'], ['π', 'Kreiszahl', '–'], ['D', 'Laufraddurchmesser', 'm'],
      ['cᵤ, cₘ', 'Tangential- und Meridiankomponente der Absolutgeschwindigkeit', 'm/s'], ['wᵤ, wₘ', 'Komponenten der Relativgeschwindigkeit', 'm/s'],
      ['c, w', 'Beträge der Absolut- und Relativgeschwindigkeit', 'm/s'], ['H_Euler', 'Theoretische Euler-Förderhöhe', 'm'], ['1, 2', 'Laufradeintritt und -austritt', '–'], g] },
  { id: 'power', title: 'Hydraulische Leistung', expressions: [eq(sub('P', 'hyd'), row(rhog, i('Q'), i('H'))), eq(sub('P', 'W'), fraction(sub('P', 'hyd'), sub('η', 'P'))),
    eq(sub('P', 'el'), fraction(sub('P', 'W'), sub('η', 'A'))), eq(sub('E', 'el'), row(sub('P', 'el'), i('t')))], variables: [
    ['P_hyd', 'An das Medium abgegebene Leistung', 'W'], ['P_W', 'Mechanische Wellenleistung', 'W'], ['P_el', 'Elektrische Leistungsaufnahme', 'W'], ['E_el', 'Elektrische Energie', 'J'],
    ['ηₚ', 'Pumpenwirkungsgrad', '–'], ['ηₐ', 'Antriebswirkungsgrad', '–'], ['t', 'Betriebsdauer', 's'], ['H', 'Förderhöhe', 'm'], q, rho, g] },
  { id: 'viscosity', title: 'Viskosität und Feststoffanteile', expressions: [eq(i('ν'), fraction(i('μ'), i('ρ'))),
    [eq(sub('ρ', 'mix'), row(o('('), n(1), o('−'), i('φ'), o(')'), sub('ρ', 'F'))), row(o('+'), i('φ'), sub('ρ', 'S'))],
    eq(sub('w', 'S'), fraction(row(i('φ'), sub('ρ', 'S')), sub('ρ', 'mix')))], variables: [
    viscosity, ['μ', 'Dynamische Viskosität', 'Pa·s'], rho, ['φ', 'Feststoffanteil am Volumen', '–'], ['ρF', 'Dichte der Flüssigkeit', 'kg/m³'],
    ['ρS', 'Dichte des Feststoffs', 'kg/m³'], ['ρmix', 'Mischungsdichte bei additiven Volumen', 'kg/m³'], ['wS', 'Feststoffanteil an der Masse', '–']] },
  { id: 'surge', title: 'Druckstoss nach Joukowsky', expressions: [eq(i('Δp'), row(i('ρ'), i('a'), i('Δv'))),
    eq(sub('t', 'ref'), fraction(row(n(2), i('L')), i('a'))), row(sub('t', 'S'), o('≤'), sub('t', 'ref'))], variables: [
    ['Δp', 'Druckänderung bei rascher Geschwindigkeitsänderung', 'Pa'], rho, ['a', 'Druckwellengeschwindigkeit', 'm/s'],
    ['Δv', 'Geschwindigkeit vor minus nach dem Ereignis', 'm/s'], ['L', 'Länge der betroffenen Leitung', 'm'], ['tref', 'Zeit bis zur Rückkehr der reflektierten Welle', 's'], ['tS', 'Schliesszeit', 's']],
    note: 'Abschätzung für schnelle Vorgänge. Bei langsamer Schliessung, mehreren Reflexionsstellen oder Kavitation ist eine instationäre Netzrechnung erforderlich.' },
];
