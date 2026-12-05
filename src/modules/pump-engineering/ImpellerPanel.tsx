import { useId, useState } from 'react';
import { CalculationStatus, CalculationTemplate } from '../../components/CalculationTemplate';
import { CalculationStep } from '../../components/CalculationStep';
import { InputSection, SelectField } from '../../components/FormFields';
import { EulerPreview } from './CalculationPreview';
import { calculateImpeller, trianglePlot, type ImpellerStation, type TriangleMethod } from './impeller';
import { PumpFormulas, PumpValues } from './PumpCalculationParts';
import { QuantityField } from './QuantityField';
import type { velocityTriangle } from './specialHydraulics';
import { TechnicalLabels, TechnicalVisual } from './TechnicalVisual';
import { formatNumber as fmt, units } from './units';

function VelocityTriangle({ title, data, entry }: { title: string; data?: ReturnType<typeof velocityTriangle>; entry?: boolean }) {
  const id = useId();
  const { origin, rim, tip } = data ? trianglePlot(data) : {
    origin: { x: 46, y: 102 }, rim: { x: 185, y: 102 }, tip: { x: entry ? 46 : 146, y: 33 },
  };
  const vectors = [
    { label: 'u', key: 'soll', start: origin, end: rim },
    { label: 'c', key: 'pump', start: origin, end: tip },
    { label: 'w', key: 'head', start: rim, end: tip },
  ];
  const deg = (angle?: number) => angle === undefined ? undefined : angle * 180 / Math.PI;
  return <figure className="technical-triangle">
    <figcaption>{title}</figcaption>
    <svg className="technical-svg velocity-triangle" viewBox="0 0 232 134" role="img"
      aria-label={title + (data ? ' · Vektor c = u + w' : ' · schematisches Geschwindigkeitsdreieck')}>
      <defs>{vectors.map(({ key, label }) => <marker key={key} id={id + key} data-series={key} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path className="triangle-arrow" d="M0 0l8 4-8 4Z"><title>{label}</title></path>
      </marker>)}</defs>
      <path className="tech-unknown" d={'M' + tip.x + ' ' + tip.y + 'V' + origin.y + 'H' + origin.x} />
      {vectors.map(({ label, key, start, end }) => {
        if (start.x === end.x && start.y === end.y) return null;
        return <g key={key} data-series={key}>
          <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} markerEnd={'url(#' + id + key + ')'} />
          <text x={(start.x + end.x) / 2} y={(start.y + end.y) / 2 + (label === 'u' ? 16 : -5)} textAnchor="middle">{label}</text>
        </g>;
      })}
    </svg>
    {data && <TechnicalLabels values={[
      ['u', data.rim, 'm/s'], ['c', data.absolute, 'm/s'], ['w', data.relative, 'm/s'],
      ['cᵤ', data.tangential, 'm/s'], ['cₘ', data.meridional, 'm/s'], ['α', deg(data.alpha), '°'], ['β', deg(data.beta), '°'],
    ]} />}
  </figure>;
}

export function ImpellerPanel({ referenceSpeed }: { referenceSpeed?: number }) {
  const [speed, setSpeed] = useState<{ value: number | undefined }>();
  const [method, setMethod] = useState<TriangleMethod>('components');
  const [inlet, setInlet] = useState<ImpellerStation>({ tangential: 0 });
  const [outlet, setOutlet] = useState<ImpellerStation>({});
  const omega = speed === undefined ? referenceSpeed : speed.value;
  const result = calculateImpeller(omega, inlet, outlet, method);
  const state = result.invalid ? 'invalid' : result.head === undefined ? 'pending' : 'valid';

  const inletMeridional = <QuantityField label="Meridiangeschwindigkeit cₘ₁" value={inlet.meridional} units={units.velocity}
    onValue={(meridional) => setInlet({ ...inlet, meridional })} />;
  const outletMeridional = <QuantityField label="Meridiangeschwindigkeit cₘ₂" value={outlet.meridional} units={units.velocity}
    onValue={(meridional) => setOutlet({ ...outlet, meridional })} />;

  function station(title: string, sub: string, values: ImpellerStation, change: (value: ImpellerStation) => void, meridional: typeof inletMeridional) {
    return <InputSection title={title}>
      <QuantityField label={'Laufraddurchmesser D' + sub} value={values.diameter} units={units.length} onValue={(diameter) => change({ ...values, diameter })} />
      {method !== 'components' && meridional}
      {method === 'components' ? <QuantityField label={'Tangentialgeschwindigkeit cᵤ' + sub} value={values.tangential} units={units.velocity} onValue={(tangential) => change({ ...values, tangential })} />
        : <QuantityField key={method} label={(method === 'alpha' ? 'Absolutwinkel α' : 'Relativwinkel β') + sub}
          value={values[method]} units={units.angle} onValue={(value) => change({ ...values, [method]: value })} />}
    </InputSection>;
  }

  return <CalculationTemplate resultsBelowInputs onReset={() => { setSpeed(undefined); setInlet({ tangential: 0 }); setOutlet({}); setMethod('components'); }}
    inputs={<div className="pump-stack">
      <QuantityField label="Laufraddrehzahl n" value={omega} units={units.speed} onValue={(value) => setSpeed({ value })}
        description={speed === undefined && referenceSpeed !== undefined ? 'Aus der Drehzahlregelung übernommen · manuell änderbar.' : undefined} />
      <div className="pump-compact-fields">
        {station('Laufradeintritt', '₁', inlet, setInlet, inletMeridional)}
        {station('Laufradaustritt', '₂', outlet, setOutlet, outletMeridional)}
      </div>
      <details className="pump-disclosure"><summary>Ergänzungen zu Winkeln und Dreiecken</summary>
        <div className="pump-stack">
          <SelectField label="Vorgabe der Strömungsrichtung" value={method} onChange={(event) => setMethod(event.currentTarget.value as TriangleMethod)}>
            <option value="components">Tangentialkomponenten cᵤ</option><option value="alpha">Absolutwinkel α</option><option value="beta">Relativwinkel β</option>
          </SelectField>
          {method === 'components' && <div className="pump-compact-fields">{inletMeridional}{outletMeridional}</div>}
          <p className="field-description">α wird von +u zu c gemessen. β reicht von −u bis w.</p>
        </div>
      </details>
    </div>}
    formulas={<>
      <TechnicalVisual id="triangles">
        <div className="pump-triangles">
          <VelocityTriangle title="Eintritt" data={result.inlet.triangle} entry />
          <VelocityTriangle title="Austritt" data={result.outlet.triangle} />
        </div>
        {(!result.inlet.triangle || !result.outlet.triangle) && <p className="field-description">Dreiecke ohne Zahlenwerte sind schematisch.</p>}
      </TechnicalVisual>
      <PumpFormulas ids={['impeller', 'impeller-euler']} />
    </>}
    results={<PumpValues state={state} values={[
      ['Theoretische Euler-Förderhöhe', result.head, 'm', true],
      ['Umfangsgeschwindigkeit u₁', result.inlet.forEuler?.rim, 'm/s'],
      ['Umfangsgeschwindigkeit u₂', result.outlet.forEuler?.rim, 'm/s'],
    ]} />}
    status={<CalculationStatus state={state}>{state === 'invalid' ? 'Prüfe Drehzahl, Durchmesser und Geschwindigkeiten. Vorgegebene Winkel müssen zwischen 0° und 180° liegen.'
      : state === 'pending' ? 'Ergänze die Eingaben für Eintritt und Austritt.' : 'Die Euler-Förderhöhe ist aus den Laufradkomponenten berechenbar.'}</CalculationStatus>}
    trace={<div className="pump-stack">
      {([['₁', inlet, result.inlet.forEuler], ['₂', outlet, result.outlet.forEuler]] as const).map(([sub, point, data]) => data && omega !== undefined
        ? <CalculationStep key={sub} formula={'u' + sub + ' = π·D' + sub + '·n/60'}
          substituted={'π · ' + fmt(point.diameter!) + ' m · (' + fmt(omega * 60 / (2 * Math.PI)) + ' min⁻¹)/60'}
          result={fmt(data.rim) + ' m/s'} /> : null)}
      <EulerPreview inlet={result.inlet.forEuler} outlet={result.outlet.forEuler} head={result.head} />
    </div>}
  />;
}
