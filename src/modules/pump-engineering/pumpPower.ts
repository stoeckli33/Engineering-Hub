import { solveLocal } from './localHydraulics';
import { finite } from './specialHydraulics';

export type PowerTarget = 'hydraulic' | 'shaft' | 'efficiency' | 'loss';
export interface PowerInput {
  flow?: number;
  head?: number;
  density?: number;
  hydraulic?: number;
  shaft?: number;
  efficiency?: number;
}

interface PowerCalculation {
  state: 'valid' | 'invalid' | 'pending';
  message: string;
  values?: Record<PowerTarget, number | undefined>;
  usedHydraulics?: boolean;
}

export function solvePumpPower(target: PowerTarget, inputs: PowerInput): PowerCalculation {
  const { flow, head, density, efficiency: givenEfficiency, shaft: givenShaft } = inputs;
  const invalid = (message: string) => ({ state: 'invalid' as const, message });
  const direct = inputs.hydraulic;
  if ([direct, givenShaft].some((value) => value !== undefined && (!finite(value) || value < 0))) {
    return invalid('Leistungswerte müssen endlich und nichtnegativ sein.');
  }
  if (givenEfficiency !== undefined && (!finite(givenEfficiency) || givenEfficiency < 0 || givenEfficiency > 1)) {
    return invalid('Der Pumpenwirkungsgrad muss zwischen 0 und 100 % liegen.');
  }
  const usedHydraulics = target === 'hydraulic' || direct === undefined;
  if (usedHydraulics && (
    (density !== undefined && (!finite(density) || density <= 0))
    || [flow, head].some((value) => value !== undefined && (!finite(value) || value < 0))
  )) return invalid('Gib eine positive Dichte und nichtnegative Werte für Volumenstrom und Förderhöhe ein.');
  const hydraulic = usedHydraulics ? solveLocal('power', { density, flow, head }).value : direct;
  if (hydraulic === undefined) {
    const available = usedHydraulics && density !== undefined && flow !== undefined && head !== undefined;
    return available ? invalid('Die eingegebenen Werte führen zu einer numerisch ungültigen Leistung.')
      : { state: 'pending' as const, message: 'Ergänze die hydraulische Leistung oder ihre Eingangsgrössen.' };
  }

  // A known shaft reading is needed at shutoff. At Q = 0 the efficiency law cannot derive it.
  const canDeriveShaft = hydraulic > 0 && givenEfficiency !== undefined && givenEfficiency > 0;
  const shaft = givenShaft ?? (canDeriveShaft ? hydraulic / givenEfficiency : undefined);
  if (shaft !== undefined && !finite(shaft)) return invalid('Die eingegebenen Werte führen zu einer numerisch ungültigen Wellenleistung.');
  const roundoff = 8 * Number.EPSILON * Math.max(hydraulic, shaft ?? 0);
  if (shaft !== undefined && shaft < hydraulic - roundoff) return invalid('Die Wellenleistung liegt unter der hydraulischen Leistung.');
  if (hydraulic > 0 && givenEfficiency === 0) {
    return invalid('Ein Pumpenwirkungsgrad von 0 % ist mit positiver hydraulischer Leistung unvereinbar.');
  }
  if (givenShaft !== undefined && givenEfficiency !== undefined) {
    const indicated = givenShaft * givenEfficiency;
    // Independently tabulated curves and rounded manufacturer values can differ slightly.
    const tolerance = Math.max(1, 0.01 * Math.max(indicated, hydraulic));
    if (Math.abs(indicated - hydraulic) > tolerance) return invalid('Wellenleistung und Wirkungsgrad passen nicht zur hydraulischen Leistung.');
  }

  const efficiency = (shaft ?? 0) > 0 ? Math.min(1, hydraulic / shaft!) : undefined;
  const loss = shaft === undefined ? undefined : Math.max(0, shaft - hydraulic);
  const values = { hydraulic, shaft, efficiency, loss };
  const known = values[target] !== undefined;
  return { values, usedHydraulics, state: known ? 'valid' as const : 'pending' as const,
    message: known ? 'Die Leistungsbilanz ist für die eingegebenen Daten berechenbar.'
      : hydraulic === 0 && shaft === undefined ? 'Bei null hydraulischer Leistung ist eine gemessene oder tabellierte Wellenleistung erforderlich.'
        : target === 'efficiency' && shaft === 0 ? 'Bei null Wellenleistung ist der Wirkungsgrad nicht bestimmbar.'
          : 'Ergänze die Wellenleistung oder den Pumpenwirkungsgrad.' };
}
