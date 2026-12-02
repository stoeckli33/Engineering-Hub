import { Link } from 'react-router';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { Button } from '../../components/Button';
import { InputField } from '../../components/FormFields';
import { ResultCard } from '../../components/ToolContent';
import { ToolPage } from '../../pages/ToolPage';
import { calculateSystem } from './hydraulics';
import { systemCalculationPath } from './paths';
import { createExampleProject, createProject, setProject, useHydraulicProject } from './project';
import { AnalysisStatus, targetLabels } from './SystemResults';
import { formatNumber } from './units';

export function ProjectPage({ tool }: ToolModuleProps) {
  const project = useHydraulicProject();
  const density = project.fluid.density;
  const flow = project.flow;
  const analysis = calculateSystem(project);
  const { result } = analysis;

  return (
    <ToolPage title={tool.title} description={tool.description} status={tool.status} slots={{
      inputs: <InputField label="Projektname" value={project.name} onChange={(event) => setProject({ ...project, name: event.target.value })} />,
      settings: (
        <div className="pump-stack">
          <p>Das Projekt bleibt beim Wechsel der Ansicht erhalten. Beim Neuladen der Browserseite wird das Rohrreibungsbeispiel geöffnet.</p>
          <div className="pump-actions">
            <Button variant="secondary" onClick={() => setProject(createProject())}>Neues Projekt</Button>
            <Button variant="secondary" onClick={() => setProject(createExampleProject())}>Rohrreibungsbeispiel laden</Button>
            <Link to={systemCalculationPath}>Zur Anlagenberechnung</Link>
          </div>
        </div>
      ),
      results: (
        <div className="pump-fields">
          <ResultCard label="Fördermedium" value={project.fluid.name || 'Offen'} />
          <ResultCard label="Dichte ρ" value={density !== undefined && Number.isFinite(density) ? `${formatNumber(density)} kg/m³` : 'Offen'} />
          <ResultCard label="Volumenstrom Q" value={flow !== undefined && Number.isFinite(flow) ? `${formatNumber(flow * 3600)} m³/h` : 'Offen'} />
          <ResultCard label="Anlagenart" value={project.layout === 'closed-loop' ? 'Geschlossener Kreislauf' : 'Strömungsweg mit Ein- und Austritt'} />
          <ResultCard label="Aktive Rohrabschnitte" value={project.pipes.filter((pipe) => pipe.enabled).length} />
          {result && <ResultCard label={targetLabels[result.target]} value={formatNumber(result.targetValue)} unit={result.targetUnit} />}
          {result && <ResultCard label="Gesamte Verlusthöhe" value={formatNumber(result.lossHead)} unit="m" />}
        </div>
      ),
      warnings: <AnalysisStatus analysis={analysis} />,
    }} />
  );
}
