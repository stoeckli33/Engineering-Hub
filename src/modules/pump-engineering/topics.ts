export const pumpTopics = [
  { id: 'betriebspunkt', label: 'Pumpenkennlinie', description: 'Optionale Stützpunkte für Ist-Betriebspunkt, Wirkungsgrad und NPSH erforderlich.' },
  { id: 'pumpenschaltungen', label: 'Pumpenschaltungen', description: 'Berechnet die gemeinsame Förderhöhe in Serie oder den Gesamtvolumenstrom in Parallelschaltung.', formulas: ['configuration', 'curve'] },
  { id: 'aehnlichkeit', label: 'Drehzahlregelung und Ähnlichkeitsgesetze', description: 'Zeigt, wie sich Pumpenkennlinie und Betriebspunkt bei veränderter Drehzahl verschieben.', formulas: ['affinity'] },
  { id: 'npsh', label: 'NPSH – Saugverhältnisse und Kavitation', description: 'Berechnet den NPSH-Wert am Saugflansch, den Abstand zur Herstellerkennlinie und die theoretische Aufstellhöhe.' },
  { id: 'druckverlauf', label: 'Druckberechnung und Druckverlauf', description: 'Ermittelt statischen Druck oder Energiehöhe und zeigt den Druck entlang der Rohrabschnitte.', formulas: ['pressure', 'loss'] },
  { id: 'laufradhydraulik', label: 'Geschwindigkeitsdreiecke und Euler-Gleichung', description: 'Aus den Geschwindigkeitsdreiecken ergibt sich die theoretische Förderhöhe des Laufrads.' },
  { id: 'energie', label: 'Leistungsberechnung & Wirkungsgrad', description: 'Berechnet die hydraulische Leistung, die Wellenleistung, den Pumpenwirkungsgrad und die Pumpenverluste.' },
  { id: 'viskositaet', label: 'Viskosität und Feststoffe', description: 'Vergleicht Rohrverluste bei unterschiedlicher Viskosität und berechnet die Dichte einer Mischung.', formulas: ['viscosity', 'flow', 'friction'] },
  { id: 'druckstoss', label: 'Druckstoss', description: 'Schätzt die Druckänderung bei einer schnellen Änderung der Strömungsgeschwindigkeit ab.', formulas: ['surge'] },
] as const;

export type PumpTopicId = typeof pumpTopics[number]['id'];
