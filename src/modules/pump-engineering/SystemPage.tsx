import { Link } from 'react-router';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { InputSection, SelectField } from '../../components/FormFields';
import { ToolPage } from '../../pages/ToolPage';
import { calculateSystem } from './hydraulics';
import { LocalCalculator } from './LocalCalculator';
import type { HydraulicProject } from './model';
import { projectOverviewPath } from './paths';
import { PipeEditor } from './PipeEditor';
import { setProject, useHydraulicProject } from './project';
import { ProjectInputs } from './ProjectInputs';
import { QuantityField } from './QuantityField';
import { sources } from './referenceData';
import { ResistanceEditor } from './ResistanceEditor';
import { AnalysisStatus, DetailTables, Rechenweg, ResultSummary, SystemCurve, targetLabels } from './SystemResults';
import { units } from './units';

const targets = Object.keys(targetLabels) as HydraulicProject['target'][];

export function SystemPage({ tool }: ToolModuleProps) {
  const project = useHydraulicProject();
  const analysis = calculateSystem(project);
  const { result } = analysis;

  return (
    <ToolPage title={tool.title} description={tool.description} status={tool.status} slots={{
      inputs: (
        <div className="pump-stack">
          <Link to={projectOverviewPath}>Zur Projektübersicht</Link>
          <p>Die Energiebilanz gilt für einen stationären, seriellen Strömungsweg mit einem inkompressiblen Medium.</p>
          <InputSection title="Berechnungsziel">
            <SelectField label="Gesuchte Grösse" value={project.target} onChange={(event) => setProject({ ...project, target: event.currentTarget.value as HydraulicProject['target'] })}>
              {targets.map((target) => <option key={target} value={target}>{targetLabels[target]}</option>)}
            </SelectField>
            {project.target !== 'head' && <QuantityField label="Vorgegebene Förderhöhe H" value={project.specifiedHead} units={units.length} onValue={(specifiedHead) => setProject({ ...project, specifiedHead })} />}
          </InputSection>
          <ProjectInputs project={project} onChange={setProject} />
        </div>
      ),
      settings: (
        <div className="pump-stack">
          <ResistanceEditor resistance={project.resistance} onChange={(resistance) => setProject({ ...project, resistance })} />
          {project.resistance.mode === 'sections' && <PipeEditor pipes={project.pipes} onChange={(pipes) => setProject({ ...project, pipes })} />}
          <LocalCalculator />
        </div>
      ),
      results: result ? <ResultSummary result={result} /> : <p>Die Berechnung benötigt noch gültige Eingaben. Die Plausibilitätsprüfung zeigt die offenen Punkte.</p>,
      tables: result && (
        <div className="pump-stack">
          <DetailTables result={result} />
          <SystemCurve project={project} />
        </div>
      ),
      formulas: result && <Rechenweg trace={result.trace} />,
      warnings: <AnalysisStatus analysis={analysis} />,
      sources: (
        <ul className="pump-status-list">
          <li>TU Graz, Auslegung von Pumpen und Anlagen, S. 64 und 70–76</li>
          <li>TU Graz, Berechnungen, Beispiele und Lösungen, Beispiele 1, 5 und 18</li>
          <li>KSB, Auslegung von Kreiselpumpen, S. 16–25 und 76–77</li>
          <li><a href={sources.bernoulli}>DOE Fluid Flow, erweiterte Bernoulli-Gleichung</a></li>
          <li><a href={sources.energyBalance}>USBR Design Standards Nr. 14, Energiebilanz und Bilanzgrenzen</a></li>
          <li><a href={sources.losses}>US EPA EPANET 2.2, Rohrreibung und Einzelverluste</a></li>
          <li><a href={sources.colebrook}>Colebrook, Rohrreibung bei turbulenter Strömung</a></li>
          <li><a href={sources.water}>NIST Chemistry WebBook, Stoffwerte</a></li>
        </ul>
      ),
    }} />
  );
}
