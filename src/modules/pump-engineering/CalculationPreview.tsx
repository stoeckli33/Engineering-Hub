import type { SystemResult } from './hydraulics';
import { eulerHead, finite, velocityTriangle } from './specialHydraulics';
import { TraceMath } from './TraceMath';
import { formatNumber as fmt, gravity } from './units';

interface Term { symbol: string; values: string; zero: boolean }

function TermItem({ text, zero }: { text: string; zero: boolean }) {
  return <div className="pump-live-term" data-cancelled={zero}><TraceMath value={text} />{zero && <span className="visually-hidden"> entfällt</span>}</div>;
}

function Sum({ terms, numeric }: { terms: readonly Term[]; numeric?: boolean }) {
  return (
    <div className="pump-live-math">
      <TraceMath value={numeric ? '=' : 'Hₐ ='} />
      {terms.map(({ symbol, values, zero }, index) => <div key={symbol} className="pump-live-item">
        {index > 0 && <TraceMath value="+" />}<TermItem text={numeric ? values : symbol} zero={zero} />
      </div>)}
    </div>
  );
}

export function BalancePreview({ result, density }: { result: SystemResult; density?: number }) {
  const { inlet, outlet, geodeticHead, pressureHead, velocityHead, lossHead } = result;
  const terms: readonly Term[] = [
    { symbol: 'Δz', values: `${fmt(geodeticHead)} m`, zero: geodeticHead === 0 },
    { symbol: '(pₐ − pₑ)/(ρ·g)', values: inlet && outlet && finite(density)
      ? `(${fmt(outlet.absolutePressure)} Pa − ${fmt(inlet.absolutePressure)} Pa)/(${fmt(density)} kg/m³ · ${gravity} m/s²)` : `${fmt(pressureHead)} m`, zero: pressureHead === 0 },
    { symbol: '(vₐ² − vₑ²)/(2·g)', values: inlet && outlet
      ? `((${fmt(outlet.velocity)} m/s)² − (${fmt(inlet.velocity)} m/s)²)/(2·${gravity} m/s²)` : `${fmt(velocityHead)} m`, zero: velocityHead === 0 },
    { symbol: 'ΣHᵥ', values: `${fmt(lossHead)} m`, zero: lossHead === 0 },
  ];
  const target = result.target === 'outlet-pressure' ? 'Gesuchter Austrittsdruck'
    : result.target === 'inlet-pressure' ? 'Gesuchter Eintrittsdruck' : 'Gesuchte Gesamtverlusthöhe';
  const step = result.target === 'head' ? undefined : result.trace.find(({ label }) => label === target);
  const lossPressure = result.target === 'loss' && result.trace.find(({ label }) => label === 'Druckverlust');
  return (
    <div className="pump-live-calculation">
      <h4>Energiebilanz der Anlage</h4>
      <Sum terms={terms} />
      <Sum terms={terms} numeric />
      <TraceMath value={`= ${fmt(result.head)} m`} />
      {terms.some(({ zero }) => zero) && <p className="field-description">Rot durchgestrichene Terme sind für diese Eingaben null.</p>}
      {step && <div>
        <h4>{step.label}</h4><TraceMath value={step.formula} /><TraceMath value={`= ${step.substitution}`} />
        <TraceMath value={`= ${fmt(step.value)} ${step.unit}`} />
      </div>}
      {lossPressure && <div><TraceMath value={lossPressure.formula} /><TraceMath value={`= ${lossPressure.substitution}`} /><TraceMath value={`= ${fmt(result.pressureLoss / 1000)} kPa`} /></div>}
    </div>
  );
}

type Triangle = ReturnType<typeof velocityTriangle>;

export function EulerPreview({ inlet, outlet }: { inlet: Triangle; outlet: Triangle }) {
  const height = eulerHead(inlet, outlet);
  const dropInlet = Boolean(inlet && inlet.rim * inlet.tangential === 0);
  const dropOutlet = Boolean(outlet && outlet.rim * outlet.tangential === 0);

  function line(numeric: boolean) {
    const on = numeric && outlet ? `${fmt(outlet.rim)} m/s · ${fmt(outlet.tangential)} m/s` : 'u₂ · cᵤ₂';
    const off = numeric && inlet ? `${fmt(inlet.rim)} m/s · ${fmt(inlet.tangential)} m/s` : 'u₁ · cᵤ₁';
    return <div className="pump-live-math">
      <TraceMath value={numeric ? '=' : 'H_Euler ='} />
      <div className="pump-live-fraction">
        <div className="pump-live-math"><TermItem text={on} zero={dropOutlet} /><TraceMath value="−" /><TermItem text={off} zero={dropInlet} /></div>
        <TraceMath value={numeric ? `${gravity} m/s²` : 'g'} />
      </div>
      {numeric && height !== undefined && <TraceMath value={`= ${fmt(height)} m`} />}
    </div>;
  }

  return (
    <div className="pump-live-calculation">
      <h4>Euler-Gleichung des Laufrads</h4>
      {line(false)}
      {height === undefined ? <p className="field-description">Die Zahlenwerte erscheinen, sobald unter «Laufradhydraulik» Drehzahl, Durchmesser und tangentiale Geschwindigkeiten vorliegen.</p> : line(true)}
    </div>
  );
}
