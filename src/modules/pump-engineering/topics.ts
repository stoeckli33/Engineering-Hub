export const pumpTopics = [
  { id: 'betriebspunkt', label: 'Pumpenkennlinie und Betriebspunkt', formulas: ['operating'] },
  { id: 'pumpenschaltungen', label: 'Pumpenschaltungen', formulas: ['configuration', 'curve'] },
  { id: 'aehnlichkeit', label: 'Drehzahlregelung und Ähnlichkeitsgesetze', formulas: ['affinity'] },
  { id: 'npsh', label: 'NPSH und Kavitation', formulas: ['npsh'] },
  { id: 'druckverlauf', label: 'Druckberechnung und Druckverlauf', formulas: ['pressure', 'loss'] },
  { id: 'laufradhydraulik', label: 'Laufradhydraulik und Euler-Gleichung', formulas: ['impeller'] },
  { id: 'energie', label: 'Leistung und Energie', formulas: ['power'] },
  { id: 'viskositaet', label: 'Viskosität und Feststoffe', formulas: ['viscosity', 'flow', 'friction'] },
  { id: 'druckstoss', label: 'Druckstoss', formulas: ['surge'] },
] as const;

export type PumpTopicId = typeof pumpTopics[number]['id'];
