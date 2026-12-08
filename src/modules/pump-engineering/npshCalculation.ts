import { absolutePressure, velocityHead as kineticHead } from './hydraulicPrimitives';
import type { PressureReference } from './model';
import { finite, gravity } from './units';

export interface NpshInput {
  method: 'inlet' | 'flange';
  density?: number;
  pressure?: number;
  pressureReference: PressureReference;
  atmosphere?: number;
  vapour?: number;
  velocity?: number;
  inletHeight?: number;
  flangeHeight?: number;
  heightDifference?: number;
  referenceOffset?: number;
  suctionLoss?: number;
  required?: number;
}

interface NpshCalculation {
  state: 'valid' | 'invalid' | 'pending';
  message: string;
  values?: {
    absolute: number;
    pressureHead: number;
    velocityHead: number;
    heightDifference: number;
    referenceOffset: number;
    loss: number;
    availableAtFlange: number;
    available: number;
    required: number | undefined;
    margin: number | undefined;
    maxHeight: number | undefined;
  };
}

export function calculateNpsh(input: NpshInput): NpshCalculation {
  const { method, density, pressure, pressureReference, atmosphere, vapour, velocity, inletHeight, flangeHeight, suctionLoss, required,
    referenceOffset = 0 } = input;
  const fromInlet = method === 'inlet';
  const error = (message: string) => ({ state: 'invalid' as const, message });
  if (!finite(referenceOffset) || (fromInlet && [inletHeight, flangeHeight, input.heightDifference].some((value) => value !== undefined && !finite(value)))) {
    return error('Gib endliche Höhen für den Eintritt, den Saugflansch und die NPSH-Bezugsebene ein.');
  }
  if ((density !== undefined && (!finite(density) || density <= 0))
    || [vapour, velocity, required, fromInlet ? suctionLoss : undefined].some((value) => value !== undefined && (!finite(value) || value < 0))) {
    return error('Dichte muss positiv sein. Dampfdruck, Geschwindigkeiten, Verluste und NPSH erforderlich müssen nichtnegativ sein.');
  }
  const needsAtmosphere = pressureReference === 'gauge';
  if ((pressure !== undefined && !finite(pressure)) || (needsAtmosphere && atmosphere !== undefined && (!finite(atmosphere) || atmosphere <= 0))) {
    return error('Prüfe Druckbezug und Atmosphärendruck.');
  }
  const absolute = finite(pressure) && (!needsAtmosphere || finite(atmosphere)) ? absolutePressure(pressure, pressureReference, atmosphere ?? 0) : undefined;
  if (absolute !== undefined && (!finite(absolute) || absolute < 0)) return error('Der umgerechnete Absolutdruck muss nichtnegativ sein.');
  const heightDifference = !fromInlet ? 0 : Object.hasOwn(input, 'heightDifference') ? input.heightDifference
    : finite(inletHeight) && finite(flangeHeight) ? inletHeight - flangeHeight : undefined;
  const loss = fromInlet ? suctionLoss : 0;
  if (!finite(density) || !finite(absolute) || !finite(vapour) || !finite(velocity)
    || heightDifference === undefined || loss === undefined) {
    return { state: 'pending' as const, message: 'Ergänze die Eingaben für den gewählten Berechnungsbezug.' };
  }
  const specificWeight = density * gravity;
  if (!finite(specificWeight) || specificWeight <= 0) return error('Die Dichte liegt ausserhalb des berechenbaren Zahlenbereichs.');
  const pressureHead = (absolute - vapour) / specificWeight;
  const velocityHead = kineticHead(velocity);
  const availableAtFlange = pressureHead + velocityHead + heightDifference - loss;
  const available = availableAtFlange + referenceOffset;
  const margin = required === undefined ? undefined : available - required;
  const maxHeight = fromInlet && finite(inletHeight) && required !== undefined
    ? inletHeight + pressureHead + velocityHead - loss + referenceOffset - required : undefined;
  if (![availableAtFlange, available, pressureHead, velocityHead, heightDifference, margin, maxHeight].every((value) => value === undefined || finite(value))) {
    return error('Die Eingaben liegen ausserhalb des berechenbaren Zahlenbereichs.');
  }
  const state = margin === undefined ? 'pending' : margin > 0 ? 'valid' : 'invalid';
  return { state, values: { absolute, pressureHead, velocityHead, heightDifference, referenceOffset, loss, availableAtFlange, available, required, margin, maxHeight },
    message: margin === undefined ? 'Für den Vergleich fehlt NPSH erforderlich.'
      : margin > 0 ? 'NPSH vorhanden liegt über NPSH erforderlich.' : 'NPSH vorhanden erreicht oder unterschreitet NPSH erforderlich.' } as const;
}
