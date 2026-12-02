import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { App } from '../../app/App';
import { solveLocal } from './localHydraulics';
import { pumpEngineeringPath, projectOverviewPath, systemCalculationPath } from './paths';

function renderRoute(path: string) {
  return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

describe('Pump Engineering navigation and default project', () => {
  it('has calculation and project pages on the registered overview', () => {
    const overview = renderRoute(pumpEngineeringPath);

    expect(overview).toContain(`href="${projectOverviewPath}"`);
    expect(overview).toContain(`href="${systemCalculationPath}"`);
    expect(overview).toContain('Pumpenkennlinien und Betriebspunkt');
    expect(overview).toContain('Geplant');
  });

  it('shows the analytical example and its live inputs on the direct calculator link', () => {
    const calculator = renderRoute(systemCalculationPath);
    const project = renderRoute(projectOverviewPath);

    expect(calculator).toContain('Rohrleitungsabschnitte');
    expect(calculator).toContain('Berechnung / Rechenweg');
    expect(calculator).toContain('2.55');
    expect(project).toContain('2.55');
  });
});

describe('independent local inverse calculations', () => {
  const flow = Math.PI * 0.1 ** 2 / 2;
  const head = 12.5 * 2 ** 2 / (2 * 9.81);

  it('recovers velocity, diameter and loss coefficients from the example', () => {
    expect(solveLocal('velocity', { flow, diameter: 0.1 }).value).toBeCloseTo(2);
    expect(solveLocal('diameter', { flow, velocity: 2 }).value).toBeCloseTo(0.1);
    expect(solveLocal('friction', { head, diameter: 0.1, length: 50, velocity: 2 }).value).toBeCloseTo(0.025);
    expect(solveLocal('zeta', { head, velocity: 2 }).value).toBeCloseTo(12.5);
  });

  it('keeps unknown inputs distinct from zero and rejects underdetermined division', () => {
    expect(solveLocal('velocity', { diameter: 0.1 }).missing).toEqual(['flow']);
    expect(solveLocal('velocity', { diameter: 0.1, flow: 0 }).value).toBe(0);
    expect(solveLocal('zeta', { head: 0, velocity: 0 }).invalid).toEqual(['velocity']);
  });
});
