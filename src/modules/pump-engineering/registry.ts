import type { CategoryEntry } from '../../app/toolRegistryTypes';
import { plantDesign } from './anlagenauslegung/registry';
import { ProjectPage } from './ProjectPage';
import { pumpEngineeringPath, projectOverviewPath, systemCalculationPath } from './paths';
import { SystemPage } from './SystemPage';
import { pumpTopics } from './topics';
import './pump-layout.css';

const category = 'pump-engineering';

export const pumpEngineering: CategoryEntry = {
  kind: 'category', id: category, category: 'pumps', path: pumpEngineeringPath,
  title: 'Fluidmechanik', icon: '∿',
  description: 'Projektübersicht · Anlagenberechnung · Anlagenauslegung',
  synonyms: ['Pump Engineering', 'Pumpentechnik'],
  children: [
    {
      kind: 'tool', id: 'pump-project', category, title: 'Projektübersicht',
      description: 'Projektdaten und den aktuellen Berechnungsstand einsehen.', icon: '▤',
      path: projectOverviewPath, status: 'available', module: ProjectPage,
    },
    {
      kind: 'tool', id: 'pump-system', category, title: 'Anlagenberechnung', icon: '∑',
      description: 'Förderhöhe · Druckverlust · Betriebspunkt',
      path: systemCalculationPath, status: 'available', module: SystemPage,
      searchTerms: [...pumpTopics.map(({ label }) => label), 'Kv', 'Cv', 'Referenzvolumenstrom', 'Rohrnetzskizze', 'Rohrabschnittsliste',
        'Rohrrauigkeit', 'Armaturen und Formstücke', 'DN', 'NPS', 'Wanddicke', 'Geodätische Förderhöhe', 'Colebrook', 'Pauschale Saugverluste'],
      redirects: pumpTopics.map(({ id }) => ({ from: `${pumpEngineeringPath}/${id}`, search: `?abschnitt=${id}` })),
    },
    plantDesign,
  ],
};
