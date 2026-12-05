import type { EquationTerm } from '../../components/CalculationStep';
import type { SystemResult, TraceStep } from './hydraulics';
import { formatNumber as fmt, gravity as g } from './units';

function equalAtPrecision(left: number, right: number) {
  // Relative to the operands, so even small physical differences remain visible.
  return Math.abs(left - right) <= 8 * Number.EPSILON * Math.max(Math.abs(left), Math.abs(right));
}

export function balanceSteps(result: SystemResult) {
  const { inlet, outlet, geodeticHead, pressureHead, velocityHead, lossHead, density } = result;
  const known = inlet && outlet ? { inlet, outlet } : undefined;
  const terms = [
    { symbol: '(zₐ − zₑ)', text: known ? '(' + fmt(known.outlet.elevation) + ' m − ' + fmt(known.inlet.elevation) + ' m)' : fmt(geodeticHead) + ' m',
      cancelled: geodeticHead === 0 || (known && equalAtPrecision(known.outlet.elevation, known.inlet.elevation)) ? 'Eintritt und Austritt liegen auf gleicher Höhe.' : undefined },
    { symbol: '(pₐ − pₑ)/(ρ·g)', text: known ? '(' + fmt(known.outlet.absolutePressure) + ' Pa − ' + fmt(known.inlet.absolutePressure) + ' Pa)/(' + fmt(density) + ' kg/m³ · ' + g + ' m/s²)' : fmt(pressureHead) + ' m',
      cancelled: pressureHead === 0 || (known && equalAtPrecision(known.outlet.absolutePressure, known.inlet.absolutePressure)) ? 'Der statische Druck ist an beiden Bilanzgrenzen gleich.' : undefined },
    { symbol: '(vₐ² − vₑ²)/(2·g)', text: known ? '((' + fmt(known.outlet.velocity) + ' m/s)² − (' + fmt(known.inlet.velocity) + ' m/s)²)/(2·' + g + ' m/s²)' : fmt(velocityHead) + ' m',
      cancelled: velocityHead === 0 || (known && equalAtPrecision(known.outlet.velocity, known.inlet.velocity)) ? (known?.inlet.velocity === 0 && known.outlet.velocity === 0
        ? 'An beiden Bilanzgrenzen ist die angesetzte Geschwindigkeit null.' : 'Die Geschwindigkeitshöhen der beiden Bilanzgrenzen sind gleich.') : undefined },
    { symbol: 'ΣHᵥ,ᵢ', text: fmt(lossHead) + ' m', cancelled: lossHead === 0 ? 'Im aktuellen Modell ergibt sich keine hydraulische Verlusthöhe.' : undefined },
  ];
  const equation = (numeric: boolean): EquationTerm[] => terms.flatMap(({ symbol, text, cancelled }, index) => [
    ...(index ? [{ text: '+' }] : []), { text: numeric ? text : symbol, cancelled },
  ]);
  return {
    formula: [{ text: 'Hₐ =' }, ...equation(false)],
    substituted: equation(true),
    reasons: terms.flatMap(({ cancelled }) => cancelled ?? []),
  };
}

const targetSteps = {
  head: [],
  'inlet-pressure': ['Gesuchter Eintrittsdruck'],
  'outlet-pressure': ['Gesuchter Austrittsdruck'],
  loss: ['Gesuchte Gesamtverlusthöhe', 'Druckverlust'],
};

export function rearrangedSteps(result: SystemResult): TraceStep[] {
  return targetSteps[result.target].flatMap((name) => result.trace.find(({ label }) => label === name) ?? []);
}
