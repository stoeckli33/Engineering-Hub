import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { CalculationTemplate } from '../../components/CalculationTemplate';
import { InputField, SelectField } from '../../components/FormFields';
import { ToolPage } from '../../pages/ToolPage';
import { BalancePreview } from './CalculationPreview';
import { displayedCurveRange, hasFixedLoss } from './curve';
import { calculateSystem } from './hydraulics';
import { CalculationTargetSketch, HeadWaterfall, InstallationVisual } from './InstallationVisuals';
import { ImpellerPanel } from './ImpellerPanel';
import { targetIsAvailable } from './installationMode';
import { InversePanel } from './InversePanel';
import { LocalCalculator } from './LocalCalculator';
import type { HydraulicProject } from './model';
import { NpshPanel } from './NpshPanel';
import { ParallelPanel } from './ParallelPanel';
import { projectOverviewPath } from './paths';
import { PipeEditor } from './PipeEditor';
import { PowerPanel } from './PowerPanel';
import { setProject, useHydraulicProject } from './project';
import { ProjectInputs } from './ProjectInputs';
import { PumpFieldRow } from './PumpFieldRow';
import { PumpFormulas, type PumpSources } from './PumpCalculationParts';
import { affinityParabola, bestEfficiency, buildPumpCurve, findPumpOperatingPoints, pumpPointAt, scaleCurve } from './pumpCharacteristics';
import { emptyCurveRows, PumpCurveEditor, type CurveRow } from './PumpCurveEditor';
import { PumpPerformanceDiagrams } from './PumpPerformanceDiagrams';
import { QuantityField } from './QuantityField';
import { sources } from './referenceData';
import { ResistanceEditor } from './ResistanceEditor';
import { AffinityPanel, PressurePanel, PumpConfiguration, SurgePanel, ViscosityPanel } from './SpecialCalculations';
import { SystemChart, type OperatingMarkers, type PumpCurve } from './SystemChart';
import { DetailTables, Rechenweg, ResultSummary, SystemIssues, systemState, targetLabels } from './SystemResults';
import { pumpTopics, type PumpTopicId } from './topics';
import { units } from './units';
import { ValidationFields } from './validationFields';

const targets = Object.keys(targetLabels) as HydraulicProject['target'][];
const priority: Exclude<PumpTopicId, 'betriebspunkt'>[] = ['laufradhydraulik', 'energie', 'npsh', 'pumpenschaltungen',
  'aehnlichkeit', 'druckverlauf', 'viskositaet', 'druckstoss'];

export function SystemPage({ tool }: ToolModuleProps) {
  const project = useHydraulicProject();
  const analysis = useMemo(() => calculateSystem(project), [project]);
  const { result } = analysis;
  const state = systemState(analysis);
  const [search] = useSearchParams();
  const requested = pumpTopics.find(({ id }) => id === search.get('abschnitt'));
  const [rows, setRows] = useState<CurveRow[]>(emptyCurveRows);
  const [speeds, setSpeeds] = useState<{ reference?: number; adjusted?: number }>({});
  const [selectedFlow, setSelectedFlow] = useState<number>();
  const sections = useRef<Partial<Record<PumpTopicId, HTMLDetailsElement>>>({});
  const definition = useMemo(() => buildPumpCurve(rows.map(({ values }) => values)), [rows]);
  const curve = definition.curve;
  const canModelHead = project.target === 'head' || project.target === 'loss';
  const design = useMemo(() => {
    if (!canModelHead) return undefined;
    return project.target === 'head' ? result : calculateSystem({ ...project, target: 'head' }).result;
  }, [project, result, canModelHead]);
  const operating = useMemo(() => curve ? findPumpOperatingPoints(project, curve) : {}, [project, curve]);
  const best = useMemo(() => bestEfficiency(curve), [curve]);
  const scaled = useMemo(() => curve && scaleCurve(curve, speeds.reference, speeds.adjusted), [curve, speeds.reference, speeds.adjusted]);
  const adjusted = useMemo(() => scaled && findPumpOperatingPoints(project, scaled), [project, scaled]);
  const actual = operating.points?.length === 1 && !operating.overlap ? operating.points[0]
    : operating.points?.find(({ flow }) => flow === selectedFlow);
  const pumpSources: PumpSources = {
    soll: design && { ...(curve ? pumpPointAt(curve, design.flow) : undefined), flow: design.flow, head: design.head },
    ist: actual, bep: best?.isBep ? best.point : undefined,
  };
  const markers: OperatingMarkers = { soll: pumpSources.soll, ist: operating.points, bep: pumpSources.bep };
  const range = displayedCurveRange(project, [...(curve?.points.map(({ flow }) => flow) ?? []), ...(markers.soll ? [markers.soll.flow] : [])]);
  const pumps: PumpCurve[] = curve ? [{ id: 'pump', title: 'Pumpenkennlinie', points: curve.points, measurements: curve.points }] : [];
  const panels = {
    laufradhydraulik: <ImpellerPanel referenceSpeed={speeds.reference} />,
    energie: <PowerPanel project={project} sources={pumpSources} />,
    npsh: <NpshPanel project={project} sources={pumpSources} curve={curve} range={range} plantResult={result} />,
    pumpenschaltungen: <div className="pump-stack"><PumpConfiguration /><ParallelPanel project={project} onChange={setProject} /></div>,
    aehnlichkeit: <AffinityPanel project={project} result={design} speeds={speeds} onSpeeds={setSpeeds} adjusted={adjusted} referencePoint={actual}
      onAddCurve={curve ? undefined : () => openTopic('betriebspunkt')}
      renderChart={(reference, scaledFlow) => {
        const parabola = affinityParabola(reference, scaledFlow);
        const series: PumpCurve[] = [...pumps];
        if (scaled) series.push({ id: 'adjusted-pump', title: 'Pumpenkennlinie bei neuer Drehzahl', points: scaled.points });
        if (parabola.length) series.push({ id: 'affinity', title: 'Ähnlichkeitsparabel', points: parabola });
        return <SystemChart project={project} pumps={series} markers={{ soll: markers.soll, ist: scaled ? adjusted?.points : operating.points }}
          visual="affinity" />;
      }} />,
    druckverlauf: <PressurePanel project={project} result={result} />,
    viskositaet: <ViscosityPanel project={project} />,
    druckstoss: <SurgePanel project={project} />,
  } satisfies Record<Exclude<PumpTopicId, 'betriebspunkt'>, ReactNode>;

  function openTopic(id: PumpTopicId) {
    const section = sections.current[id];
    if (!section) return;
    section.open = true;
    section.scrollIntoView({ block: 'start' });
    section.querySelector('summary')?.focus({ preventScroll: true });
  }

  useEffect(() => { if (requested) openTopic(requested.id); }, [requested]);

  function topicDetails(id: PumpTopicId, children: ReactNode) {
    const entry = pumpTopics.find((item) => item.id === id)!;
    return <details key={id} id={'pump-' + id} className="pump-disclosure pump-topic" ref={(section) => {
      if (section) sections.current[id] = section;
      else delete sections.current[id];
    }}>
      <summary>{entry.label}<span className="field-description pump-summary-description">{entry.description}</span></summary>
      {children}
    </details>;
  }

  const resistanceInputs = <ResistanceEditor resistance={project.resistance} onChange={(resistance) => setProject({ ...project, resistance })} />;
  const resistanceFormulas = <details className="pump-disclosure"><summary>Ergänzungen zu den Widerstandsformeln</summary>
    <PumpFormulas ids={project.resistance.mode === 'sections' ? ['friction', 'loss'] : ['curve']} />
  </details>;
  const visualProject = project.resistance.mode === 'sections' ? project : { ...project, pipes: [] };
  const resistanceVisual = <div className="pump-stack"><InstallationVisual project={visualProject} result={result} />{resistanceFormulas}</div>;

  return <ToolPage className="pump-workspace" title={tool.title} description={tool.description}
    introduction={<div className="pump-project-setup"><section className="tool-section" aria-labelledby="hydraulic-project-heading">
      <h2 className="tool-section-title" id="hydraulic-project-heading">Projektname</h2>
      <div className="pump-project-name">
        <InputField label="Projektname" className="pump-project-control" value={project.name} onChange={(event) => setProject({ ...project, name: event.currentTarget.value })} />
        <Link to={projectOverviewPath}>Projektübersicht</Link>
      </div>
    </section>
      <section className="tool-section" aria-labelledby="hydraulic-target-heading">
        <h2 className="tool-section-title" id="hydraulic-target-heading">Berechnungsziel</h2>
        <div className="pump-goal-layout">
          <ValidationFields.Provider value={analysis.issues}><div className="pump-stack">
            <SelectField label="Gesuchte Grösse" error={analysis.issues.find((issue) => issue.fields?.includes('target'))?.message}
              value={project.target} onChange={(event) => setProject({ ...project, target: event.currentTarget.value as HydraulicProject['target'] })}>
              {targets.filter((target) => target === project.target || targetIsAvailable(project, target))
                .map((target) => <option key={target} value={target}>{targetLabels[target]}</option>)}
            </SelectField>
            {project.target !== 'head' && <PumpFieldRow fields={['specifiedHead']}>
              <QuantityField label="Vorgegebene Förderhöhe H" field="specifiedHead" value={project.specifiedHead}
                units={units.length} onValue={(specifiedHead) => setProject({ ...project, specifiedHead })} />
            </PumpFieldRow>}
          </div></ValidationFields.Provider>
          <CalculationTargetSketch target={project.target} />
        </div>
      </section>
    </div>}
    slots={{
      inputs: <ValidationFields.Provider value={analysis.issues}><div className="pump-stack">
        <ProjectInputs project={project} onChange={setProject} />
        {topicDetails('betriebspunkt', <PumpCurveEditor rows={rows} onRows={setRows} message={definition.message} issue={definition.issue}
          operating={operating} selected={actual} onSelect={setSelectedFlow} best={best} flow={project.flow} density={project.fluid.density} />)}
      </div></ValidationFields.Provider>,
      settings: <ValidationFields.Provider value={analysis.issues}>
        <details className="pump-disclosure" open><summary>Widerstände und Rohrabschnitte</summary>
          {project.resistance.mode === 'sections'
            ? <PipeEditor pipes={project.pipes} sketch={project} systemResult={result}
                setup={{ inputs: resistanceInputs, visual: resistanceVisual }}
                onChange={(pipes) => setProject({ ...project, pipes })} />
            : <div className="pump-resistance-layout">{resistanceInputs}{resistanceVisual}</div>}
        </details>
      </ValidationFields.Provider>,
      results: <div className="pump-stack">
        <div className="pump-results-layout">
          <CalculationTemplate results={result && <ResultSummary result={result} state={state} />}
            status={<SystemIssues analysis={analysis} />} trace={<BalancePreview result={result} state={state} />} />
          <SystemChart project={project} pumps={pumps} markers={markers} />
        </div>
        <div className="pump-supplements">
          {result && <HeadWaterfall project={project} result={result} />}
          {curve && <PumpPerformanceDiagrams curve={curve} markers={markers} range={range} />}
        </div>
        {hasFixedLoss(project) && result && <p className="field-description">Der Auslegungspunkt gilt für die direkt vorgegebenen Verluste bei diesem Volumenstrom.</p>}
      </div>,
      advanced: <div className="pump-additional-grid">{priority.map((id) => topicDetails(id, panels[id]))}
        <LocalCalculator /><InversePanel project={project} onChange={setProject} />
      </div>,
      tables: result && <details className="pump-disclosure"><summary>Bilanzgrenzen und Verlusttabellen</summary><DetailTables result={result} /></details>,
      formulas: result && <details className="pump-disclosure"><summary>Ausführlicher Rechenweg</summary>
        <CalculationTemplate inputTitle={false} inputs={<Rechenweg trace={result.trace} state={state} />}
          formulas={<PumpFormulas ids={['energy', 'flow']} />} />
      </details>,
      sources: <details className="pump-disclosure"><summary>Quellen anzeigen</summary><ul className="pump-status-list">
        <li>TU Graz, Auslegung von Pumpen und Anlagen, S. 64 und 70–76</li>
        <li>TU Graz, Berechnungen, Beispiele und Lösungen</li>
        <li>TU Graz, Berechnung NPSH-Anlage, PDF-S. 1</li>
        <li>Helmut Jaberg, Drehzahlregelung von Kreisel- und Verdrängerpumpen, PDF-S. 2–8</li>
        <li>Hydraulische Grundlagen Kreiselpumpen, PDF-S. 58–62</li>
        <li>KSB, Auslegung von Kreiselpumpen, S. 16–25 und 76–77</li>
        <li><a href={sources.bernoulli}>DOE Fluid Flow, erweiterte Bernoulli-Gleichung</a></li>
        <li><a href={sources.losses}>US EPA EPANET 2.2, Rohrreibung und Einzelverluste</a></li>
        <li><a href={sources.colebrook}>Colebrook, Rohrreibung bei turbulenter Strömung</a></li>
        <li><a href={sources.water}>NIST Chemistry WebBook, Stoffwerte</a></li>
        <li><a href="https://datatool.pumps.org/pump-fundamentals/pump-curves.html">Hydraulic Institute, Pumpenkennlinien und Leistungsdaten</a></li>
        <li><a href="https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/npsh-1116954">KSB, NPSH und Saugflanschbezug</a></li>
        <li><a href="https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/velocity-triangle-1116038">KSB, Geschwindigkeitsdreiecke und Winkeldefinitionen</a></li>
        <li><a href="https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/pump-affinity-laws-1117584">KSB, Ähnlichkeitsgesetze und Pumpenleistung</a></li>
        <li><a href="https://usbr.gov/tsc/techreferences/hydraulics_lab/pubs/EM/EM03.pdf#page=21">USBR, Druckstoss bei schneller Schliessung</a></li>
      </ul></details>,
    }} />;
}
