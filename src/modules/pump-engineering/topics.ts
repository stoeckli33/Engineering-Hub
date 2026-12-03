export const pumpTopics = [
  { id: 'betriebspunkt', label: 'Pumpenkennlinie und Betriebspunkt', description: 'Aus den Stützpunkten entsteht die Pumpenkennlinie. Ihr Schnitt mit der Anlagenkennlinie ergibt den Betriebspunkt.', formulas: ['operating'] },
  { id: 'pumpenschaltungen', label: 'Pumpenschaltungen', description: 'Berechnet die gemeinsame Förderhöhe in Serie oder den Gesamtvolumenstrom in Parallelschaltung.', formulas: ['configuration', 'curve'] },
  { id: 'aehnlichkeit', label: 'Drehzahlregelung und Ähnlichkeitsgesetze', description: 'Zeigt, wie sich Pumpenkennlinie und Betriebspunkt bei veränderter Drehzahl verschieben.', formulas: ['affinity'] },
  { id: 'npsh', label: 'NPSH und Kavitation', description: 'Berechnet die verfügbare Zulaufhöhe und vergleicht sie mit den Angaben der Pumpe.', formulas: ['npsh'] },
  { id: 'druckverlauf', label: 'Druckberechnung und Druckverlauf', description: 'Ermittelt statischen Druck oder Energiehöhe und zeigt den Druck entlang der Rohrabschnitte.', formulas: ['pressure', 'loss'] },
  { id: 'laufradhydraulik', label: 'Laufradhydraulik und Euler-Gleichung', description: 'Aus den Geschwindigkeitsdreiecken ergibt sich die theoretische Förderhöhe des Laufrads.', formulas: ['impeller'] },
  { id: 'energie', label: 'Leistung und Energie', description: 'Zeigt die hydraulische Leistung und mit Betriebsdauer und Wirkungsgraden den Stromverbrauch.', formulas: ['power'] },
  { id: 'viskositaet', label: 'Viskosität und Feststoffe', description: 'Vergleicht Rohrverluste bei unterschiedlicher Viskosität und berechnet die Dichte einer Mischung.', formulas: ['viscosity', 'flow', 'friction'] },
  { id: 'druckstoss', label: 'Druckstoss', description: 'Schätzt die Druckänderung bei einer schnellen Änderung der Strömungsgeschwindigkeit ab.', formulas: ['surge'] },
] as const;

export type PumpTopicId = typeof pumpTopics[number]['id'];
