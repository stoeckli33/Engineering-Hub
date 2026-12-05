import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { App } from '../../app/App';
import { calculateDishedHead, parseDimension } from './dishedHead';
import { dishedHead, pressureVessels } from './registry';

function renderAt(path: string) {
  return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

describe('Klöpperboden', () => {
  it('reproduces the five dimensions for the supplied example', () => {
    const { dimensions, issues } = calculateDishedHead(1000, 10);
    expect(issues).toEqual([]);
    expect(dimensions).toMatchObject({ r1: 1000, r2: 100, h1: 35 });
    expect(dimensions?.h2).toBeCloseTo(188.95, 9);
    expect(dimensions?.h3).toBeCloseTo(223.95, 9);
  });

  it('accepts decimal points, commas and Swiss grouping', () => {
    expect(parseDimension("1'000,25")).toBe(1000.25);
    expect(parseDimension('1’000.25')).toBe(1000.25);
    expect(parseDimension('10,5')).toBe(10.5);
    expect(parseDimension('10.5')).toBe(10.5);
    expect(parseDimension("10'00")).toBeNaN();
    expect(parseDimension('')).toBeUndefined();
  });

  it('keeps incomplete values open and marks nonpositive, nonfinite and implausible inputs', () => {
    expect(calculateDishedHead(1000)).toEqual({ issues: [] });
    for (const invalid of [0, -10, NaN, Infinity]) {
      expect(calculateDishedHead(invalid, 10).issues[0]?.fields).toEqual(['diameter']);
      expect(calculateDishedHead(1000, invalid).issues[0]?.fields).toEqual(['thickness']);
    }
    for (const thickness of [400, 500, 600]) {
      const result = calculateDishedHead(1000, thickness);
      expect(result.dimensions).toBeUndefined();
      expect(result.issues[0]?.fields).toEqual(['thickness']);
    }
    expect(calculateDishedHead(Number.MAX_VALUE, Number.MAX_VALUE * 0.39).dimensions).toBeUndefined();
  });

  it('links the category from Maschinenbau and opens the calculator at both registered addresses', () => {
    expect(renderAt('/maschinenbau')).toMatch(new RegExp('class="overview-card"[^>]*href="' + pressureVessels.path + '"'));
    for (const path of [pressureVessels.path, dishedHead.path]) {
      const page = renderAt(path);
      expect(page).toContain('<h1 class="page-title">Klöpperboden (DIN 28011)</h1>');
      expect(page.match(/inputMode="decimal"/gi)).toHaveLength(2);
      expect(page).toContain('Klöpperboden im Schnitt');
      expect(page).toContain('<mo>≥</mo>');
      expect(page).toContain('Geometrische Berechnung nach DIN 28011. Kein Festigkeitsnachweis.');
    }
  });
});
