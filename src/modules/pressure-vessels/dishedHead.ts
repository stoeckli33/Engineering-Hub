import type { FieldIssue } from '../../components/validationFields';
import { parseDecimal } from '../../lib/quantity';

// All dimensions in this calculator are in millimetres.
export const knuckleRatio = 0.1;
export const flangeFactor = 3.5;
export const depthDiameterFactor = 0.1935;
export const depthThicknessFactor = 0.455;

export function parseDimension(text: string) {
  const trimmed = text.trim();
  const grouped = /^[+-]?\d{1,3}(?:['’]\d{3})+(?:[.,]\d*)?$/.test(trimmed);
  return parseDecimal(grouped ? trimmed.replace(/['’]/g, '') : trimmed);
}

export function calculateDishedHead(diameter?: number, thickness?: number) {
  const issues: FieldIssue[] = [];
  if (diameter !== undefined && (!Number.isFinite(diameter) || diameter <= 0)) {
    issues.push({ fields: ['diameter'], message: 'Der Aussendurchmesser muss grösser als null sein.' });
  }
  if (thickness !== undefined && (!Number.isFinite(thickness) || thickness <= 0)) {
    issues.push({ fields: ['thickness'], message: 'Die Wandstärke muss grösser als null sein.' });
  }
  if (issues.length || diameter === undefined || thickness === undefined) return { issues };

  const r1 = diameter;
  const r2 = knuckleRatio * diameter;
  // The inner radius at the cylindrical flange must leave room for the knuckle.
  if (diameter / 2 - thickness <= r2) {
    issues.push({ fields: ['thickness'], message: 'Die Wandstärke lässt bei diesem Aussendurchmesser keinen Platz für den inneren Krempenradius.' });
    return { issues };
  }

  const h1 = flangeFactor * thickness;
  const h2 = depthDiameterFactor * diameter - depthThicknessFactor * thickness;
  const h3 = h1 + h2;
  if (![r2, h2, h3].every((value) => Number.isFinite(value) && value > 0)) {
    issues.push({ fields: ['diameter', 'thickness'], message: 'Die Eingaben liegen ausserhalb des berechenbaren Zahlenbereichs.' });
    return { issues };
  }
  return { dimensions: { r1, r2, h1, h2, h3 }, issues };
}
