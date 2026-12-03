import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { InputField, InputSection, SelectField } from '../../components/FormFields';
import { FormulaPanel } from '../../components/FormulaPanel';
import { ToolPage } from '../../pages/ToolPage';
import { BalancePreview, EulerPreview } from './CalculationPreview';
import { calculateSystem } from './hydraulics';
import { hydraulicFormulas } from './formulas';
import { LocalCalculator } from './LocalCalculator';
import { InversePanel } from './InversePanel';
import type { HydraulicProject } from './model';
import { ParallelPanel } from './ParallelPanel';
import { projectOverviewPath } from './paths';
import { PipeEditor } from './PipeEditor';
import { setProject, useHydraulicProject } from './project';
import { ProjectInputs } from './ProjectInputs';
import { QuantityField } from './QuantityField';
import { sources } from './referenceData';
import { ResistanceEditor } from './ResistanceEditor';
import { DetailTables, Rechenweg, ResultSummary, SystemIssues, targetLabels } from './SystemResults';
import { SystemChart, type PumpCurve } from './SystemChart';
import { affinityParabola, findPumpOperatingPoints, fitPumpCurve, scaleFittedCurve, type OperatingPoints, type PumpPoint } from './pumpCharacteristics';
import { AffinityPanel, EnergyPanel, ImpellerPanel, impellerCalculations, NpshPanel, OperatingPoint, PressurePanel, PumpConfiguration, SurgePanel, ViscosityPanel, type ImpellerInputs } from './SpecialCalculations';
import { pumpTopics, type PumpTopicId } from './topics';
import { units } from './units';
import { ValidationFields } from './validationFields';

const targets = Object.keys(targetLabels) as HydraulicProject['target'][];
const baseFormulas = ['energy', 'flow', 'friction', 'loss', 'curve', 'power'];

export function SystemPage({ tool }: ToolModuleProps) {
  const project = useHydraulicProject();
  const analysis = useMemo(() => calculateSystem(project), [project]);
  const { result } = analysis;
  const [search] = useSearchParams();
  const requested = pumpTopics.find(({ id }) => id === search.get('abschnitt'));
  const [active, setActive] = useState<PumpTopicId | undefined>(requested?.id);
  const [pumpPoints, setPumpPoints] = useState<Partial<PumpPoint>[]>(() => Array.from({ length: 6 }, () => ({})));
  const [pointCount, setPointCount] = useState(3);
  const [speeds, setSpeeds] = useState<{ reference?: number; adjusted?: number }>({});
  const [impeller, setImpeller] = useState<ImpellerInputs>({ cu1: 0 });
  const { eulerInlet, eulerOutlet } = impellerCalculations(impeller);
  const sections = useRef<Partial<Record<PumpTopicId, HTMLElement>>>({});
  const topic = pumpTopics.find(({ id }) => id === active);
  const groupIds: readonly string[] = topic?.formulas ?? baseFormulas;
  const fit = useMemo(() => fitPumpCurve(pumpPoints.slice(0, pointCount)), [pumpPoints, pointCount]);
  const { curve } = fit;
  const scaled = useMemo(() => curve && scaleFittedCurve(curve, speeds.reference, speeds.adjusted), [curve, speeds]);
  const operating = useMemo<OperatingPoints>(() => curve ? findPumpOperatingPoints(project, curve.anchors, curve.headAt) : { message: fit.message }, [project, curve, fit.message]);
  const adjusted = useMemo(() => scaled && findPumpOperatingPoints(project, scaled.anchors, scaled.headAt), [project, scaled]);
  const referencePoint = operating.points?.length === 1 ? operating.points[0] : undefined;
  const pumps: PumpCurve[] = [];
  if (curve) pumps.push({ id: 'pump', title: 'Pumpenkennlinie', points: curve.points, measurements: curve.anchors, intersections: operating.points });
  if (scaled) pumps.push({ id: 'adjusted-pump', title: 'Pumpenkennlinie bei neuer Drehzahl', points: scaled.points, intersections: adjusted?.points });
  const panels = {
    pumpenschaltungen: <><PumpConfiguration /><ParallelPanel project={project} onChange={setProject} /></>,
    aehnlichkeit: <AffinityPanel project={project} result={result} speeds={speeds} onSpeeds={setSpeeds} adjusted={adjusted} referencePoint={referencePoint}
      onAddCurve={curve ? undefined : () => openTopic('betriebspunkt')}
      renderChart={(reference, scaledFlow) => {
        const parabola = affinityParabola(reference, scaledFlow);
        const curves: PumpCurve[] = parabola.length ? [...pumps, { id: 'affinity', title: 'Ähnlichkeitsparabel', points: parabola }] : pumps;
        return <SystemChart project={project} pumps={curves} title="Drehzahlregelung · H/Q-Diagramm" />;
      }} />,
    npsh: <NpshPanel project={project} result={result} />,
    druckverlauf: <PressurePanel project={project} result={result} />,
    laufradhydraulik: <ImpellerPanel values={impeller} onChange={setImpeller} />,
    viskositaet: <ViscosityPanel project={project} result={result} />,
    druckstoss: <SurgePanel project={project} />,
  } satisfies Record<Exclude<PumpTopicId, 'betriebspunkt' | 'energie'>, ReactNode>;

  function openTopic(id: PumpTopicId) {
    const section = sections.current[id];
    if (!section) return;
    if (section instanceof HTMLDetailsElement) section.open = true;
    section.scrollIntoView({ block: 'start' });
    section.querySelector<HTMLElement>('summary, h3')?.focus({ preventScroll: true });
    setActive(id);
  }

  useEffect(() => {
    if (requested) openTopic(requested.id);
  }, [requested]);

  function topicDetails(id: Exclude<PumpTopicId, 'energie'>, children: ReactNode) {
    const entry = pumpTopics.find((item) => item.id === id)!;
    const ids: readonly string[] = entry.formulas;
    return (
      <details key={id} id={`pump-${id}`} className="pump-disclosure pump-topic" ref={(section) => { if (section) sections.current[id] = section; }}
        onToggle={(event) => { if (event.currentTarget.open) setActive(id); else setActive((previous) => previous === id ? undefined : previous); }}>
        <summary>{entry.label}<span className="field-description pump-summary-description">{entry.description}</span></summary>
        <div className="pump-stack">
          {children}
          <div className="pump-inline-formulas"><FormulaPanel groups={hydraulicFormulas.filter((group) => ids.includes(group.id))} active={ids} /></div>
        </div>
      </details>
    );
  }

  return (
    <ToolPage title={tool.title} description={tool.description} status={tool.status}
      introduction={<section className="tool-section" aria-labelledby="hydraulic-project-heading">
        <h2 className="tool-section-title" id="hydraulic-project-heading">Projektname</h2>
        <div className="pump-project-name">
          <InputField label="Projektname" className="pump-project-control" value={project.name} onChange={(event) => setProject({ ...project, name: event.currentTarget.value })} />
          <Link to={projectOverviewPath}>Projektübersicht</Link>
        </div>
      </section>}
      sidebar={<div className="pump-formula-sidebar" data-specialized={Boolean(topic && active !== 'energie')}><FormulaPanel groups={hydraulicFormulas.filter(({ id }) => groupIds.includes(id))} active={topic?.formulas ?? (project.target === 'head' ? ['energy', project.resistance.mode === 'sections' ? 'friction' : 'curve'] : ['energy', 'loss'])} /></div>} slots={{
      inputs: (
        <ValidationFields.Provider value={analysis.issues}><div className="pump-stack">
          <InputSection title="Berechnungsziel">
            <SelectField label="Gesuchte Grösse" error={analysis.issues.find((issue) => issue.fields?.includes('target'))?.message} value={project.target} onChange={(event) => setProject({ ...project, target: event.currentTarget.value as HydraulicProject['target'] })}>
              {targets.filter((target) => project.layout === 'open-path' || target === 'head' || target === 'loss' || target === project.target).map((target) => <option key={target} value={target}>{targetLabels[target]}</option>)}
            </SelectField>
            {project.target !== 'head' && <QuantityField label="Vorgegebene Förderhöhe H" field="specifiedHead" value={project.specifiedHead} units={units.length} onValue={(specifiedHead) => setProject({ ...project, specifiedHead })} />}
          </InputSection>
          <ProjectInputs project={project} onChange={setProject} />
        </div></ValidationFields.Provider>
      ),
      settings: (
        <ValidationFields.Provider value={analysis.issues}>
          <details className="pump-disclosure" open><summary>Widerstände und Rohrabschnitte</summary><div className="pump-stack">
            <ResistanceEditor resistance={project.resistance} onChange={(resistance) => setProject({ ...project, resistance })} />
            {project.resistance.mode === 'sections' && <PipeEditor pipes={project.pipes} sketch={project} onChange={(pipes) => setProject({ ...project, pipes })} />}
          </div></details>
        </ValidationFields.Provider>
      ),
      results: <div className="pump-stack">
        {result && <ResultSummary result={result} />}
        <section className="pump-stack" aria-labelledby="hydraulic-calculation-heading">
          <h3 id="hydraulic-calculation-heading">Berechnung</h3>
          {result && <BalancePreview result={result} density={project.fluid.density} />}
          <EulerPreview inlet={eulerInlet} outlet={eulerOutlet} />
        </section>
        <section className="pump-stack pump-topic" id="pump-energie" ref={(section) => { if (section) sections.current.energie = section; }}>
          <h3 tabIndex={-1}>Leistung und Energie</h3>
          <p className="field-description">{pumpTopics.find(({ id }) => id === 'energie')?.description}</p>
          <EnergyPanel project={project} result={result} />
        </section>
        {result && <SystemChart project={project} pumps={pumps} />}
        <SystemIssues analysis={analysis} />
        {topicDetails('betriebspunkt', <OperatingPoint rows={pumpPoints} count={pointCount} onCount={setPointCount}
          onPoint={(index, point) => setPumpPoints((rows) => rows.map((row, position) => position === index ? point : row))} operating={operating} adjusted={adjusted} />)}
      </div>,
      advanced: <div className="pump-stack">
        {pumpTopics.map(({ id }) => id !== 'betriebspunkt' && id !== 'energie' ? topicDetails(id, panels[id]) : null)}
        <LocalCalculator />
        <InversePanel project={project} onChange={setProject} />
      </div>,
      tables: result && <details className="pump-disclosure"><summary>Bilanzgrenzen und Verlusttabellen</summary><DetailTables result={result} /></details>,
      formulas: result && <Rechenweg trace={result.trace} />,
      sources: (
        <details className="pump-disclosure"><summary>Quellen anzeigen</summary><ul className="pump-status-list">
          <li>TU Graz, Auslegung von Pumpen und Anlagen, S. 64 und 70–76</li>
          <li>TU Graz, Berechnungen, Beispiele und Lösungen, Beispiele 1, 5 und 18</li>
          <li>KSB, Auslegung von Kreiselpumpen, S. 16–25 und 76–77</li>
          <li><a href={sources.bernoulli}>DOE Fluid Flow, erweiterte Bernoulli-Gleichung</a></li>
          <li><a href={sources.energyBalance}>USBR Design Standards Nr. 14, Energiebilanz und Bilanzgrenzen</a></li>
          <li><a href={sources.losses}>US EPA EPANET 2.2, Rohrreibung und Einzelverluste</a></li>
          <li><a href={sources.colebrook}>Colebrook, Rohrreibung bei turbulenter Strömung</a></li>
          <li><a href={sources.water}>NIST Chemistry WebBook, Stoffwerte</a></li>
          <li><a href="https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/pump-affinity-laws-1117584">KSB, Ähnlichkeitsgesetze und Pumpenleistung</a></li>
          <li><a href="https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/npsh-1116954">KSB, NPSH und Saugflanschbezug</a></li>
          <li><a href="https://datatool.pumps.org/pump-fundamentals/pump-principles">Hydraulic Institute, NPSH₃ und Förderhöhenabfall</a></li>
          <li><a href="https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/operating-point-1117036">KSB, Betriebspunkt und Drehzahlregelung</a></li>
          <li><a href="https://usbr.gov/tsc/techreferences/hydraulics_lab/pubs/EM/EM03.pdf#page=21">USBR, Druckstoss bei schneller Schliessung</a></li>
        </ul></details>
      ),
    }} />
  );
}
