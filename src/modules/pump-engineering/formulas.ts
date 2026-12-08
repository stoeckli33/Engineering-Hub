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
{ id: 'operating', title: 'Stationärer Betriebspunkt', expressions: [
    eq(row(sub('H', 'P'), o('('), sub('Q', 'Ist'), o(')')), row(sub('H', 'A'), o('('), sub('Q', 'Ist'), o(')'))),
    eq(i('ΔQ'), row(sub('Q', 'Ist'), o('−'), sub('Q', 'Soll'))),
    eq(sub('ΔQ', 'rel'), fraction(i('ΔQ'), sub('Q', 'Soll'))),
    eq(sub('ΔQ', 'BEP'), row(fraction(sub('Q', 'Ist'), sub('Q', 'BEP')), o('−'), n(1))),
  ], variables: [['Hₚ', 'Förderhöhe der Pumpe', 'm'], ['Hₐ', 'Förderhöhe der Anlage', 'm'], q,
    ['Q_Ist, Q_Soll', 'Volumenstrom am Schnittpunkt bzw. Auslegungspunkt', 'm³/s'], ['Q_BEP', 'Volumenstrom am Bestpunkt', 'm³/s'],
    ['ΔQ', 'Volumenstromabweichung zum Auslegungspunkt', 'm³/s'], ['ΔQ_rel, ΔQ_BEP', 'Relative Abweichung zum Sollpunkt bzw. Bestpunkt', '–']],
    explanation: 'Die Kennlinienwerte werden zwischen gültigen Stützpunkten linear interpoliert. Wirkungsgrad, NPSH und Wellenleistung haben jeweils einen eigenen Datenbereich.',
    note: 'Die Schnittpunktsuche verwendet den gemeinsamen Gültigkeitsbereich. Relative Werte werden für die Anzeige mit 100 multipliziert.' },
  { id: 'configuration', title: 'Pumpenschaltungen', expressions: [eq(sub('H', 'ges'), row(sub('H', '1'), o('+'), sub('H', '2'))), eq(sub('Q', 'ges'), row(sub('Q', '1'), o('+'), sub('Q', '2')))],
    variables: [['H₁, H₂', 'Förderhöhen der Pumpen bei gleichem Q', 'm'], ['Hges', 'Förderhöhe der Serienschaltung', 'm'],
      ['Q₁, Q₂', 'Pumpenvolumenströme bei gleicher H', 'm³/s'], ['Qges', 'Volumenstrom der Parallelschaltung', 'm³/s']] },
  { id: 'affinity', title: 'Ähnlichkeitsgesetze', expressions: [eq(i('r'), fraction(sub('n', '2'), sub('n', '1'))), eq(sub('Q', '2'), row(sub('Q', '1'), i('r'))),
    eq(sub('H', '2'), row(sub('H', '1'), square(i('r')))), eq(sub('P', '2'), row(sub('P', '1'), `<msup>${i('r')}${n(3)}</msup>`)),
    eq(sub('H', 'Ähnl'), row(sub('H', '1'), square(row(o('('), fraction(i('Q'), sub('Q', '1')), o(')')))))],
    variables: [['n₁, n₂', 'Ursprüngliche und neue Drehzahl', 'min⁻¹'], ['r', 'Drehzahlverhältnis', '–'], ['Q₁, Q₂', 'Volumenstrom am ähnlichen Punkt', 'm³/s'],
      ['H₁, H₂', 'Förderhöhe am ähnlichen Punkt', 'm'], ['P₁, P₂', 'Leistung am ähnlichen Punkt', 'W'], q, ['H_Ähnl', 'Förderhöhe auf der Ähnlichkeitsparabel', 'm']],
    note: 'Für gleiches Laufrad, gleiche Dichte und näherungsweise gleichen Wirkungsgrad. Der Anlagenbetriebspunkt verschiebt sich abhängig von der Anlagenkennlinie.' },
{ id: 'npsh-inlet', title: 'Verfügbarer NPSH aus Eintrittsdaten', expressions: [
    [eq(sub('NPSH', 'S'), fraction(row(sub('p', 'e'), o('−'), sub('p', 'd')), rhog)),
      row(o('+'), fraction(square(sub('v', 'e')), g2)), row(o('+'), o('('), sub('z', 'e'), o('−'), sub('z', 's'), o(')')), row(o('−'), sub('ΣH', 'v,S'))],
  ], variables: [['NPSHₛ', 'NPSH vorhanden am Saugstutzen', 'm'], ['pₑ, p_d', 'Absoluter Eintritts- und Dampfdruck', 'Pa'],
    ['vₑ', 'Eintrittsgeschwindigkeit', 'm/s'], ['zₑ, zₛ', 'Eintritts- und Flanschhöhe mit gleichem Datum', 'm'],
    ['ΣHᵥ,S', 'Verluste bis zum Saugflansch', 'm'], rho, g],
    explanation: 'Beim offenen Behälter entspricht pₑ dem absoluten Atmosphärendruck. In die Verlustsumme gehen nur die Saugabschnitte ein.' },
  { id: 'npsh-flange', title: 'Verfügbarer NPSH am Saugflansch', expressions: [
    [eq(sub('NPSH', 'S'), fraction(row(sub('p', 's'), o('−'), sub('p', 'd')), rhog)), row(o('+'), fraction(square(sub('v', 's')), g2))],
  ], variables: [['NPSHₛ', 'NPSH vorhanden am Saugstutzen', 'm'], ['pₛ, p_d', 'Absoluter Saugflansch- und Dampfdruck', 'Pa'],
    ['vₛ', 'Geschwindigkeit am Saugflansch', 'm/s'], rho, g],
    explanation: 'Der gemessene Saugdruck erfasst die vorgeschalteten Verluste bereits.' },
  { id: 'npsh-reference', title: 'Korrektur auf die NPSH-Bezugsebene', expressions: [
    eq(sub('Δz', 'ref'), row(sub('z', 's'), o('−'), sub('z', 'ref'))),
    eq(sub('NPSH', 'A'), row(sub('NPSH', 'S'), o('+'), sub('Δz', 'ref'))),
  ], variables: [['Δzᵣₑf', 'Saugstutzenhöhe minus Höhe der NPSH-Bezugsebene', 'm']] },
  { id: 'npsh-comparison', title: 'Abstand zum erforderlichen NPSH', expressions: [
    eq(i('ΔNPSH'), row(sub('NPSH', 'A'), o('−'), sub('NPSH', 'R'))),
  ], variables: [['NPSHₐ', 'NPSH vorhanden auf der Bezugsebene', 'm'], ['NPSHᵣ', 'Erforderlicher NPSH laut Hersteller', 'm'],
    ['ΔNPSH', 'Differenz zum erforderlichen NPSH', 'm']],
    explanation: 'Vergleiche Werte bei gleichem Volumenstrom, gleicher Pumpenkonfiguration und am gleichen Höhenbezug.' },
  { id: 'npsh-3', title: 'Abstand zum NPSH₃', expressions: [
    eq(sub('ΔNPSH', '3'), row(sub('NPSH', 'A'), o('−'), sub('NPSH', '3'))),
  ], variables: [
    ['NPSH₃', 'Kennlinienwert bei 3 % Förderhöhenabfall der ersten Stufe', 'm'], ['ΔNPSH₃', 'Differenz zum NPSH₃-Wert', 'm']],
    explanation: 'Vergleiche Werte bei gleichem Volumenstrom, gleicher Pumpenkonfiguration und am gleichen Höhenbezug.' },
  { id: 'npsh-height', title: 'Theoretisch maximal zulässige Aufstellhöhe', expressions: [
    [eq(sub('z', 's,max'), sub('z', 'e')), row(o('+'), fraction(row(sub('p', 'e'), o('−'), sub('p', 'd')), rhog)),
      row(o('+'), fraction(square(sub('v', 'e')), g2)), row(o('−'), sub('ΣH', 'v,S')), row(o('+'), sub('Δz', 'ref')), row(o('−'), sub('NPSH', 'R'))],
  ], variables: [['zₛ,max', 'Saugflanschhöhe beim Erreichen des erforderlichen NPSH', 'm']],
    explanation: 'Grenzfall bei Gleichheit von vorhandenem und erforderlichem NPSH. Gültig für die angesetzten Saugverluste.' },
  { id: 'pressure', title: 'Statischer Druck und Totalenergie', expressions: [eq(sub('p', 'dyn'), fraction(row(i('ρ'), square(i('v'))), n(2))),
    eq(sub('p', 'abs'), row(rhog, o('('), sub('h', 'tot'), o('−'), i('z'), o(')'), o('−'), sub('p', 'dyn'))),
    eq(sub('p', 'rel'), row(sub('p', 'abs'), o('−'), sub('p', 'atm'))),
    eq(sub('h', 'aus'), row(sub('h', 'ein'), o('−'), sub('H', 'v')))], variables: [
    ['p_dyn', 'Geschwindigkeitsdruck', 'Pa'], ['p_abs', 'Statischer Absolutdruck', 'Pa'], ['p_rel', 'Statischer Relativdruck', 'Pa'], ['p_atm', 'Absoluter Atmosphärendruck', 'Pa'],
    ['hₜₒₜ', 'Absolute Totalenergiehöhe', 'm'], ['h_ein, h_aus', 'Totalenergiehöhe vor bzw. nach dem Rohrabschnitt', 'm'], ['Hᵥ', 'Verlusthöhe des Rohrabschnitts', 'm'], rho, v, height, g] },
{ id: 'impeller', title: 'Geschwindigkeiten am Laufrad', expressions: [
    eq(i('u'), fraction(row(i('π'), i('D'), i('n')), n(60))),
    eq(i('c⃗'), row(i('u⃗'), o('+'), i('w⃗'))),
    eq(sub('w', 'u'), row(sub('c', 'u'), o('−'), i('u'))), eq(sub('w', 'm'), sub('c', 'm')),
  ], variables: [['u', 'Umfangsgeschwindigkeit des Laufrads', 'm/s'], ['n', 'Drehzahl für die angezeigte Gleichung', 'min⁻¹'], ['π', 'Kreiszahl', '–'], ['D', 'Laufraddurchmesser', 'm'],
    ['cᵤ, cₘ', 'Tangential- und Meridiankomponente der Absolutgeschwindigkeit', 'm/s'], ['wᵤ, wₘ', 'Komponenten der Relativgeschwindigkeit', 'm/s'],
    ['c, w', 'Absolute und relative Geschwindigkeit', 'm/s'], ['α, β', 'Winkel von +u zu c und von −u zu w', '°']],
    explanation: 'Die Strömungswinkel folgen aus den Komponenten. Winkel können alternativ als Eingabe dienen.' },
  { id: 'impeller-euler', title: 'Theoretische Euler-Förderhöhe', expressions: [
    eq(sub('H', 'th'), fraction(row(sub('u', '2'), sub('c', '2u'), o('−'), sub('u', '1'), sub('c', '1u')), i('g'))),
    eq(sub('c', '1u'), n(0)), eq(sub('α', '1'), row(n(90), o('°'))),
  ], variables: [['H_th', 'Theoretische Förderhöhe', 'm'], ['1, 2', 'Laufradeintritt und -austritt', '–'], g],
    explanation: 'Die Umfangskomponenten bestimmen die Energieübertragung. Die beiden letzten Gleichungen gelten bei drallfreiem Eintritt und positiver Meridiangeschwindigkeit.' },
  { id: 'power-hydraulic', title: 'Hydraulische Leistung', expressions: [eq(sub('P', 'hyd'), row(i('ρ'), o('·'), i('g'), o('·'), i('Q'), o('·'), i('H')))],
    variables: [['P_hyd', 'An das Fördermedium übertragene Leistung', 'W'], ['H', 'Förderhöhe', 'm'], q, rho, g],
    explanation: 'Die hydraulische Leistung entspricht dem Energiezuwachs des Fördermediums pro Sekunde.' },
  { id: 'power-shaft', title: 'Pumpenwellenleistung', expressions: [eq(sub('P', 'W'), fraction(sub('P', 'hyd'), sub('η', 'P')))],
    variables: [['P_W', 'Mechanische Wellenleistung', 'W'], ['η_P', 'Pumpenwirkungsgrad', '–']],
    explanation: 'Mechanische Leistung an der Pumpenwelle. Die Division setzt einen positiven Wirkungsgrad voraus.' },
  { id: 'power-efficiency', title: 'Pumpenwirkungsgrad', expressions: [eq(sub('η', 'P'), fraction(sub('P', 'hyd'), sub('P', 'W')))],
    variables: [['η_P', 'Pumpenwirkungsgrad', '–']],
    explanation: 'Anteil der hydraulischen Leistung an der positiven Wellenleistung.' },
  { id: 'power-loss', title: 'Verlustleistung der Pumpe', expressions: [eq(sub('P', 'V'), row(sub('P', 'W'), o('−'), sub('P', 'hyd')))],
    variables: [['P_V', 'Leistungsverluste innerhalb der Pumpe', 'W']],
    explanation: 'Differenz zwischen zugeführter Wellenleistung und Nutzleistung.' },
  { id: 'viscosity', title: 'Kinematische Viskosität', expressions: [eq(i('ν'), fraction(i('μ'), i('ρ')))],
    variables: [viscosity, ['μ', 'Dynamische Viskosität', 'Pa·s'], rho] },
  { id: 'solids', title: 'Mischungsdichte und Feststoffanteil', expressions: [
    [eq(sub('ρ', 'mix'), row(o('('), n(1), o('−'), i('φ'), o(')'), sub('ρ', 'F'))), row(o('+'), i('φ'), sub('ρ', 'S'))],
    eq(sub('w', 'S'), fraction(row(i('φ'), sub('ρ', 'S')), sub('ρ', 'mix')))], variables: [
    ['φ', 'Feststoffanteil am Volumen', '–'], ['ρF', 'Dichte der Flüssigkeit', 'kg/m³'],
    ['ρS', 'Dichte des Feststoffs', 'kg/m³'], ['ρmix', 'Mischungsdichte bei additiven Volumen', 'kg/m³'], ['wS', 'Feststoffanteil an der Masse', '–']] },
  { id: 'surge', title: 'Druckstoss nach Joukowsky', expressions: [eq(i('Δp'), row(i('ρ'), i('a'), i('Δv'))),
    eq(sub('t', 'ref'), fraction(row(n(2), i('L')), i('a'))), row(sub('t', 'S'), o('≤'), sub('t', 'ref'))], variables: [
    ['Δp', 'Druckänderung bei rascher Geschwindigkeitsänderung', 'Pa'], rho, ['a', 'Druckwellengeschwindigkeit', 'm/s'],
    ['Δv', 'Geschwindigkeit vor minus nach dem Ereignis', 'm/s'], ['L', 'Länge der betroffenen Leitung', 'm'], ['tref', 'Zeit bis zur Rückkehr der reflektierten Welle', 's'], ['tS', 'Schliesszeit', 's']],
    note: 'Abschätzung für schnelle Vorgänge. Bei langsamer Schliessung, mehreren Reflexionsstellen oder Kavitation ist eine instationäre Netzrechnung erforderlich.' },
];
