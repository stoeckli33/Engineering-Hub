import type { CategoryEntry, ToolEntry } from '../../app/toolRegistryTypes';
import { ProjectPage } from './ProjectPage';
import { pumpEngineeringPath, projectOverviewPath, systemCalculationPath } from './paths';
import { SystemPage } from './SystemPage';
import './pump-layout.css';

const category = 'pump-engineering';

function plannedTool(id: string, slug: string, title: string, description: string, icon: string): ToolEntry {
  return { kind: 'tool', id, category, title, description, icon, path: `${pumpEngineeringPath}/${slug}`, status: 'planned' };
}

export const pumpEngineering: CategoryEntry = {
  kind: 'category', id: category, category: 'pumps', path: pumpEngineeringPath,
  title: 'Pump Engineering', icon: '∿',
  description: 'Hydraulische Anlagen, Rohrleitungen und Pumpen als gemeinsames Projekt untersuchen.',
  children: [
    {
      kind: 'tool', id: 'pump-project', category, title: 'Projektübersicht',
      description: 'Projektdaten und den aktuellen Berechnungsstand einsehen.', icon: '▤',
      path: projectOverviewPath, status: 'available', module: ProjectPage,
    },
    {
      kind: 'tool', id: 'pump-system', category, title: 'Anlagenberechnung', icon: '∑',
      description: 'Förderhöhe, Druck und Verluste eines hydraulischen Strangs berechnen.',
      path: systemCalculationPath, status: 'available', module: SystemPage,
    },
    plannedTool('pump-operating-point', 'betriebspunkt', 'Pumpenkennlinien und Betriebspunkt', 'Kennlinien erfassen und ihren Schnittpunkt mit der Anlagenkennlinie bestimmen.', '⌁'),
    plannedTool('pump-configurations', 'pumpenschaltungen', 'Pumpenschaltungen', 'Pumpen in Serie und parallel untersuchen.', '↔'),
    plannedTool('pump-affinity', 'aehnlichkeit', 'Ähnlichkeitsgesetze', 'Kennlinien und Betriebspunkte bei veränderter Drehzahl untersuchen.', '∼'),
    plannedTool('pump-npsh', 'npsh', 'NPSH und Kavitation', 'Verfügbare Saughöhe und NPSH-Reserve beurteilen.', '≈'),
    plannedTool('pump-pressure-profile', 'druckverlauf', 'Druckberechnung und Druckverlauf', 'Statischen Druck und Energiehöhe entlang der Anlage darstellen.', '↗'),
    plannedTool('pump-impeller', 'laufradhydraulik', 'Laufradhydraulik und Euler-Gleichung', 'Geschwindigkeitsdreiecke und Laufradkennzahlen auswerten.', '△'),
    plannedTool('pump-energy', 'energie', 'Leistung und Energie', 'Leistungsaufnahme und Energieverbrauch vergleichen.', '⚡'),
    plannedTool('pump-viscous', 'viskositaet', 'Viskosität und Feststoffe', 'Den Einfluss des Fördermediums auf Anlage und Pumpe untersuchen.', 'μ'),
    plannedTool('pump-surge', 'druckstoss', 'Druckstoss', 'Druckänderungen bei schnellen Strömungsänderungen abschätzen.', '↯'),
  ],
};
