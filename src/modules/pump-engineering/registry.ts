import type { CategoryEntry } from '../../app/toolRegistryTypes';
import { ProjectPage } from './ProjectPage';
import { pumpEngineeringPath, projectOverviewPath, systemCalculationPath } from './paths';
import { SystemPage } from './SystemPage';
import { pumpTopics } from './topics';
import './pump-layout.css';

const category = 'pump-engineering';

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
      description: 'Förderhöhe, Druckverluste und Betriebspunkt aus den Projektdaten bestimmen.',
      path: systemCalculationPath, status: 'available', module: SystemPage,
      searchTerms: pumpTopics.map(({ label }) => label),
      redirects: pumpTopics.map(({ id }) => ({ from: `${pumpEngineeringPath}/${id}`, search: `?abschnitt=${id}` })),
    },
  ],
};
