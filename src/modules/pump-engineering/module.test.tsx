import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { App } from '../../app/App';
import { calculateSystem } from './hydraulics';
import { changeInstallationMode, installationMode, targetIsAvailable } from './installationMode';
import { solveLocal } from './localHydraulics';
import { pumpEngineeringPath, projectOverviewPath, systemCalculationPath } from './paths';
import { pumpTopics } from './topics';
import { createExampleProject } from './project';

function renderRoute(path: string) {
  return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

describe('Pump Engineering navigation and default project', () => {
  it('has calculation and project pages on the registered overview', () => {
    for (const path of ['/pumpentechnik', pumpEngineeringPath]) {
      const overview = renderRoute(path).split('<main')[1];
      expect(overview).toContain('>Fluidmechanik</h1>');
      expect(overview).toContain(`href="${projectOverviewPath}"`);
      expect(overview).toContain(`href="${systemCalculationPath}"`);
      expect(overview).not.toContain('Karten zum Verschieben gedrückt halten');
      for (const { id } of pumpTopics) expect(overview).not.toContain(`id="pump-${id}"`);
    }
  });

  it('shows the analytical example and its live inputs on the direct calculator link', () => {
    const calculator = renderRoute(systemCalculationPath);
    const project = renderRoute(projectOverviewPath);

    expect(calculator).toContain('Rohrleitungsabschnitte');
    expect(calculator).toContain('Berechnung / Rechenweg');
    expect(calculator).toContain('Förderhöhe über Volumenstrom');
    expect(calculator).toContain('<mfrac>');
    const goal = calculator.indexOf('>Berechnungsziel</h2>');
    expect(goal).toBeGreaterThan(calculator.indexOf('>Projektname</label>'));
    expect(goal).toBeLessThan(calculator.indexOf('>Gegebene Eingabeparameter</summary>'));
    expect(calculator).toContain('>Fördermedium mit Feststoffgehalt</summary>');
    expect(calculator.match(/role="tab"/g)).toHaveLength(3);
    expect(calculator).toContain('schematisches Geschwindigkeitsdreieck');
    expect(calculator).toContain('Rohrnetzskizze');
    expect(calculator).toContain('pump-target-result');
    expect(calculator).toContain('>Zusätzliche Ergebnisse</summary>');
    expect(calculator).toContain('role="math"');
    for (const { id, label } of pumpTopics) {
      const start = calculator.indexOf(`<details id="pump-${id}" class="pump-disclosure pump-topic">`);
      expect(start).toBeGreaterThan(0);
      expect(calculator.slice(start, calculator.indexOf('</summary>', start))).toContain(label.replace('&', '&amp;'));
    }
    expect(calculator).toContain('<dt>η_P</dt><dd>Pumpenwirkungsgrad</dd>');
    const mainResults = calculator.slice(calculator.indexOf('pump-target-result'), calculator.indexOf('id="pump-laufradhydraulik"'));
    expect(mainResults).toContain('Bernoulli');
    expect(mainResults).not.toContain('Euler-Gleichung');
    expect(calculator).not.toContain('<details class="formula-group"');
    expect(calculator).not.toContain('Übungsaufgaben und Referenzberechnungen');
    expect(calculator).toContain('2.55');
    expect(project).toContain('2.55');
  });
});

describe('installation modes', () => {
  it('calculates loop losses, elevation for open tanks, and pressure head for closed tanks', () => {
    const example = createExampleProject();
    const project = {
      ...example, fluid: { ...example.fluid, density: 1000 },
      inlet: { ...example.inlet, pressure: 0 },
      outlet: { ...example.outlet, elevation: 7, pressure: 49_050 },
    };
    const loop = calculateSystem(project).result!;
    const open = changeInstallationMode(project, 'open-tanks');
    const openResult = calculateSystem(open).result!;
    const closed = changeInstallationMode(open, 'closed-tanks');
    const closedResult = calculateSystem(closed).result!;
    expect(installationMode(project)).toBe('closed-loop');
    expect(openResult.head - loop.head).toBeCloseTo(7);
    expect(closedResult.head - openResult.head).toBeCloseTo(5);
    expect(closedResult.velocityHead).toBe(0);
    expect(changeInstallationMode(closed, 'closed-loop').pipes).toBe(project.pipes);
  });

  it('makes pressure targets available only at suitable boundaries', () => {
    const closed = changeInstallationMode(createExampleProject(), 'closed-tanks');
    expect(targetIsAvailable(closed, 'outlet-pressure')).toBe(true);
    const open = changeInstallationMode({ ...closed, target: 'outlet-pressure' }, 'open-tanks');
    expect(open.target).toBe('head');
    expect(targetIsAvailable(open, 'outlet-pressure')).toBe(false);
    expect(changeInstallationMode({ ...closed, target: 'inlet-pressure' }, 'closed-loop').target).toBe('head');
    expect(changeInstallationMode({ ...closed, target: 'loss' }, 'closed-loop').target).toBe('loss');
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
