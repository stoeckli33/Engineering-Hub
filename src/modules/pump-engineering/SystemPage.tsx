import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { Button } from '../../components/Button';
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
import { createHydraulicPump, type HydraulicProject, type PumpSetup } from './model';
import { NpshPanel } from './NpshPanel';
import { ParallelPanel } from './ParallelPanel';
import { plantEditorPath, projectOverviewPath } from './paths';
import { updateDiagramPipes } from '../../hydraulics/diagram';
import { PipeEditor } from './PipeEditor';
import { PowerPanel } from './PowerPanel';
import { setProject, useHydraulicProject } from './project';
import { ProjectInputs } from './ProjectInputs';
import { PumpFieldRow } from './PumpFieldRow';
import { PumpFormulas, type PumpSources } from './PumpCalculationParts';
import { affinityParabola, bestEfficiency, buildPumpCurve, combinePumpCurves, findPumpOperatingPoints, pumpGroupPoint,
  pumpPointAt, scaleCurve } from './pumpCharacteristics';
import { PumpCurveEditor } from './PumpCurveEditor';
import { PumpGroupPanel } from './PumpGroupPanel';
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
  const [initialPump] = useState(createHydraulicPump);
  const primary = project.pumpSetup?.primary ?? initialPump;
  const rows = primary.curve;
  const speeds = project.pumpSetup?.speeds ?? {};
  const updatePumpSetup = (values: Partial<PumpSetup>) => setProject({ ...project, pumpSetup: { ...project.pumpSetup, primary, ...values } });
  const [selectedFlow, setSelectedFlow] = useState<number>();
  const sections = useRef<Partial<Record<PumpTopicId, HTMLDetailsElement>>>({});
  const resistanceSection = useRef<HTMLDetailsElement>(null);
  const definition = useMemo(() => buildPumpCurve(rows.map(({ values }) => values)), [rows]);
  const primaryCurve = definition.curve;
  const secondaryRows = project.pumpSetup?.secondary?.curve;
  const secondary = useMemo(() => buildPumpCurve(secondaryRows?.map(({ values }) => values) ?? []), [secondaryRows]);
  const connection = project.pumpSetup?.connection ?? 'series';
  const combined = useMemo(() => primaryCurve && secondary.curve ? combinePumpCurves(primaryCurve, secondary.curve, connection) : undefined,
    [primaryCurve, secondary.curve, connection]);
  const useCombined = !project.diagram && project.pumpSetup?.useCombined === true;
  const parallelGroup = useCombined && connection === 'parallel';
  const curve = useCombined ? combined?.curve : primaryCurve;
  const canModelHead = project.target === 'head' || project.target === 'loss';
  const design = useMemo(() => {
    if (!canModelHead) return undefined;
    return project.target === 'head' ? result : calculateSystem({ ...project, target: 'head' }).result;
  }, [project, result, canModelHead]);
  const operating = useMemo(() => {
    const points = curve ? findPumpOperatingPoints(project, curve) : {};
    if (!useCombined || !primaryCurve || !secondary.curve || !points.points) return points;
    const second = secondary.curve;
    return { ...points, points: points.points.map((point) => pumpGroupPoint(point, primaryCurve, second, connection)) };
  }, [project, curve, useCombined, primaryCurve, secondary.curve, connection]);
  const best = useMemo(() => bestEfficiency(curve), [curve]);
  const scaled = useMemo(() => curve && scaleCurve(curve, speeds.reference, speeds.adjusted), [curve, speeds.reference, speeds.adjusted]);
  const adjusted = useMemo(() => scaled && findPumpOperatingPoints(project, scaled), [project, scaled]);
  const actual = operating.points?.length === 1 && !operating.overlap ? operating.points[0]
    : operating.points?.find(({ flow }) => flow === selectedFlow);
  const pumpSources: PumpSources = {
    soll: design && { ...(!useCombined && curve ? pumpPointAt(curve, design.flow) : undefined), flow: design.flow, head: design.head },
    ist: actual, bep: best?.isBep ? best.point : undefined,
  };
  const markers: OperatingMarkers = { soll: pumpSources.soll, ist: operating.points, bep: pumpSources.bep };
  const range = displayedCurveRange(project, [...(curve?.points.map(({ flow }) => flow) ?? []), ...(markers.soll ? [markers.soll.flow] : [])]);
  const pumps: PumpCurve[] = curve ? [{ id: 'pump',
    title: useCombined ? `Gemeinsame Kennlinie · ${connection === 'series' ? 'Serie' : 'Parallel'}` : 'Pumpenkennlinie',
    points: curve.points, measurements: useCombined ? undefined : curve.points }] : [];
  const panels = {
    laufradhydraulik: <ImpellerPanel referenceSpeed={speeds.reference} />,
    energie: <PowerPanel project={project} sources={pumpSources} />,
    npsh: <NpshPanel project={parallelGroup ? { ...project, flow: undefined } : project} sources={parallelGroup ? {} : pumpSources}
      curve={parallelGroup ? undefined : primaryCurve} range={range} plantResult={result} individualSuctionRequired={parallelGroup} />,
    pumpenschaltungen: <div className="pump-stack"><PumpConfiguration />
      {!project.diagram && <PumpGroupPanel project={project} first={primaryCurve} second={secondary} combined={combined}
        activeOperating={useCombined ? operating : undefined} onSetup={updatePumpSetup} />}
      {project.diagram ? <p className="field-description">Der grafische Editor verwaltet die Rohrverbindungen dieses Projekts. Verzweigte Schemata benötigen einen Netzsolver.</p>
        : <ParallelPanel project={project} onChange={setProject} />}</div>,
    aehnlichkeit: <AffinityPanel project={project} result={design} speeds={speeds} onSpeeds={(speeds) => updatePumpSetup({ speeds })} adjusted={adjusted} referencePoint={actual}
      onAddCurve={curve ? undefined : () => useCombined ? openPumpGroup() : openTopic('betriebspunkt')}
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

  function reveal(section: HTMLDetailsElement | null | undefined) {
    if (!section) return;
    section.open = true;
    section.scrollIntoView({ block: 'start' });
    section.querySelector('summary')?.focus({ preventScroll: true });
  }

  function openTopic(id: PumpTopicId) {
    reveal(sections.current[id]);
  }

  function openPumpGroup() {
    const section = sections.current.pumpenschaltungen;
    if (!section) return;
    section.open = true;
    reveal(section.querySelector<HTMLDetailsElement>('#pump-group-curves'));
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
      <div className="pump-actions">
        <Button variant="secondary" onClick={() => reveal(resistanceSection.current)}>Rohrabschnitte und Armaturen</Button>
        {!project.diagram && <Button variant="secondary" onClick={openPumpGroup}>Pumpenkennlinien verschalten</Button>}
        <Link to={plantEditorPath}>Zum Anlageneditor</Link>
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
        {topicDetails('betriebspunkt', <PumpCurveEditor rows={rows} onRows={(curve) => updatePumpSetup({ primary: { ...primary, curve } })} message={definition.message} issue={definition.issue}
          operating={operating} combined={useCombined} selected={actual} onSelect={setSelectedFlow} best={best} flow={project.flow} density={project.fluid.density} />)}
      </div></ValidationFields.Provider>,
      settings: <ValidationFields.Provider value={analysis.issues}>
        <details className="pump-disclosure" ref={resistanceSection} open><summary>Widerstände und Rohrabschnitte</summary>
          {project.resistance.mode === 'sections'
            ? <PipeEditor pipes={project.pipes} sketch={project} systemResult={result}
                setup={{ inputs: resistanceInputs, visual: resistanceVisual }}
                onChange={(pipes) => setProject(updateDiagramPipes(project, pipes))} />
            : <div className="pump-resistance-layout">{resistanceInputs}{resistanceVisual}</div>}
        </details>
      </ValidationFields.Provider>,
      results: <div className="pump-stack">
        {useCombined && <p className="field-description" role="status">{curve ? pumps[0].title : combined?.message ?? 'Für das Hauptdiagramm fehlen gültige Kennlinien beider Pumpen.'}</p>}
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
        <li><a href={sources.churchill}>Churchill, Rohrreibung in allen Strömungsregimen</a></li>
        <li><a href={sources.valveFlow}>Spirax Sarco, Durchflusskoeffizienten Kv und Cv</a></li>
        <li><a href={sources.fittingCorrelations}>fluids.fittings, Crane-, Hooper- und Darby-Verlustansätze</a></li>
        <li><a href={sources.water}>NIST Chemistry WebBook, Stoffwerte</a></li>
        <li><a href="https://datatool.pumps.org/pump-fundamentals/pump-curves.html">Hydraulic Institute, Pumpenkennlinien und Leistungsdaten</a></li>
        <li><a href="https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/npsh-1116954">KSB, NPSH und Saugflanschbezug</a></li>
        <li><a href="https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/velocity-triangle-1116038">KSB, Geschwindigkeitsdreiecke und Winkeldefinitionen</a></li>
        <li><a href="https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/pump-affinity-laws-1117584">KSB, Ähnlichkeitsgesetze und Pumpenleistung</a></li>
        <li><a href="https://usbr.gov/tsc/techreferences/hydraulics_lab/pubs/EM/EM03.pdf#page=21">USBR, Druckstoss bei schneller Schliessung</a></li>
      </ul></details>,
    }} />;
}
