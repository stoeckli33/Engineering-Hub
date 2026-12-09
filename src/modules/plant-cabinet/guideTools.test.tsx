import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CareCalendarPage } from './CareCalendarPage';
import { PlantHealthPage } from './PlantHealthPage';
import { SubstratePage } from './SubstratePage';
import { calendarToday, careTasks, completeCare, groupCareTasks, mergeCare, parseCare, planNewPlants, setReservoir, updateCarePlan,
  createCare } from './careCalendar';
import type { Plant } from './model';
import { assessPlantHealth } from './plantHealth';
import { potVolume, substrateMix, wateringSystems, type SubstrateGroup, type WateringSystem } from './substrate';

describe('Pflanzengesundheits-Check', () => {
  it('prioritises symptoms with environmental support and treats PPFD and DLI as one measurement family', () => {
    const suggestions = assessPlantHealth(['yellow', 'elongated', 'yellow'], { ppfd: 20, ppfdRange: [40, 80, 100], dli: 1, dliRange: [3, 6] });
    expect(suggestions[0]).toMatchObject({ id: 'light-low', score: 9 });
    expect(suggestions[0].evidence).toHaveLength(2);
    const unknown = assessPlantHealth(['yellow', 'elongated'], { ppfd: NaN, ppfdRange: [40, 80, 100] });
    expect(unknown[0]).toMatchObject({ id: 'light-low', evidence: [], score: 5 });
    expect(assessPlantHealth([], { ppfd: 20, ppfdRange: [40, 80, 100] })).toEqual([]);
  });

  it('flags observed pests and root rot for prompt checks with sources', () => {
    const results = assessPlantHealth(['pests', 'rot'], {});
    expect(results.filter(({ urgency }) => urgency === 'high').map(({ id }) => id)).toEqual(['pests', 'roots']);
    expect(results.every(({ source, actions, checks }) => source.url.startsWith('https:') && actions && checks)).toBe(true);
    expect(assessPlantHealth(['yellow'], {}).find(({ id }) => id === 'roots')?.urgency).toBe('normal');
  });
});

describe('Substrat-Rechner', () => {
  const basic = { widthCm: 20, heightCm: 20, potCount: 1 };

  it('calculates cylindrical and square pots, freeboard and root ball', () => {
    expect(potVolume({ ...basic, shape: 'cylinder' })?.totalLitres).toBeCloseTo(2 * Math.PI, 12);
    const square = potVolume({ ...basic, shape: 'square', freeboardCm: 5, rootBallLitres: 1, potCount: 3 });
    expect(square).toEqual({ litresPerPot: 5, totalLitres: 15 });
    expect(potVolume({ ...basic, shape: 'frustum', bottomWidthCm: 10, freeboardCm: 10 })?.totalLitres).toBeCloseTo(Math.PI * 10 * (100 + 150 + 225) / 12000, 12);
    expect(potVolume({ ...basic, shape: 'frustum' })).toEqual(potVolume({ ...basic, shape: 'cylinder' }));
  });

  it('rejects impossible dimensions, bad quantities and invalid inputs', () => {
    expect(potVolume({ ...basic, shape: 'frustum', bottomWidthCm: 22 })).toBeUndefined();
    expect(potVolume({ ...basic, shape: 'cylinder', freeboardCm: 20 })).toBeUndefined();
    expect(potVolume({ ...basic, shape: 'cylinder', rootBallLitres: 7 })).toBeUndefined();
    expect(potVolume({ ...basic, shape: 'square', widthCm: 0 })).toBeUndefined();
    expect(potVolume({ ...basic, shape: 'square', heightCm: NaN })).toBeUndefined();
    expect(potVolume({ ...basic, shape: 'square', potCount: 1.5 })).toBeUndefined();
    expect(substrateMix('aroid', 'classic', Infinity)).toBeUndefined();
  });

  it('conserves calculated quantities and makes every recipe exactly 100 percent', () => {
    const groups: SubstrateGroup[] = ['aroid', 'moisture', 'epiphyte', 'succulent', 'standard'];
    for (const system of Object.keys(wateringSystems) as WateringSystem[]) {
      for (const group of groups) {
        const result = substrateMix(group, system, 2.25)!;
        expect(result.components.reduce((sum, { percent }) => sum + percent, 0)).toBe(100);
        expect(result.components.reduce((sum, { litres }) => sum + litres, 0)).toBeCloseTo(2.25, 12);
      }
    }
    expect(substrateMix('epiphyte', 'wick', 2)?.guidance).toContain('Eingeschränkt');
    expect(substrateMix('epiphyte', 'classic', 2)?.components).not.toEqual(substrateMix('aroid', 'classic', 2)?.components);
  });
});

describe('Pflegekalender', () => {
  const plant: Plant = { id: 'test-plant', name: 'Aloe im Regal', species: 'monstera', stage: 'young', shelf: 'top', measurements: [] };

  it('suggests conditional checks and assigns new plants a personal start date', () => {
    const data = planNewPlants(createCare('2026-01-01'), [plant], '2026-03-27');
    const tasks = careTasks(data, [plant], '2026-03-29');
    expect(tasks.find(({ kind }) => kind === 'moisture')).toMatchObject({ plantName: plant.name, dueOn: '2026-04-03' });
    expect(tasks.some(({ kind }) => kind === 'reservoir')).toBe(false);
    expect(groupCareTasks(tasks, '2026-03-29').upcoming.some(({ kind }) => kind === 'moisture')).toBe(true);
    expect(groupCareTasks(tasks, '2026-03-29').overdue.some(({ kind }) => kind === 'clean')).toBe(true);
    const enabled = setReservoir(data, plant.id, true, '2026-03-29');
    expect(careTasks(enabled, [plant], '2026-03-29').find(({ kind }) => kind === 'reservoir')?.dueOn).toBe('2026-04-03');
    expect(calendarToday(new Date(2026, 2, 29, 17))).toBe('2026-03-29');
  });

  it('keeps changed dates, recurrence and completion history across serialisation', () => {
    const data = planNewPlants(createCare('2026-01-01'), [plant], '2026-01-01');
    const task = careTasks(data, [plant], '2026-01-09').find(({ kind }) => kind === 'moisture')!;
    const updated = updateCarePlan(data, task.id, { interval: 2, dueOn: '2026-01-10' });
    const changedTask = careTasks(updated, [plant], '2026-01-09').find(({ kind }) => kind === 'moisture')!;
    expect(groupCareTasks([changedTask], '2026-01-10').today).toHaveLength(1);
    const checked = completeCare(updated, changedTask, '2026-01-10', 'done');
    const restored = parseCare(JSON.parse(JSON.stringify(checked)));
    expect(restored.history[0]).toMatchObject({ id: 'done', plantName: plant.name, completedOn: '2026-01-10' });
    expect(careTasks(restored, [plant], '2026-01-11').find(({ kind }) => kind === 'moisture')?.dueOn).toBe('2026-01-12');
    expect(completeCare(restored, changedTask, '2026-01-10', 'duplicate').history).toHaveLength(1);
    expect(careTasks(restored, [], '2026-01-11').some(({ plantId }) => plantId === plant.id)).toBe(false);
    expect(restored.history[0].plantId).toBe(plant.id);
  });

  it('merges without repeating events and rejects broken dates, duplicate history or formats', () => {
    const initial = createCare('2026-01-01');
    const done = completeCare(initial, careTasks(initial, [], '2026-01-15')[0], '2026-01-15', 'one');
    expect(mergeCare(done, done).history).toHaveLength(1);
    expect(() => parseCare({ ...done, startedOn: '2026-02-30' })).toThrow();
    expect(() => parseCare({ ...done, history: [...done.history, ...done.history] })).toThrow();
    expect(() => parseCare({ ...done, plans: { 'cabinet:airflow': { interval: -1 } } })).toThrow();
    expect(() => parseCare({ ...done, version: 99 })).toThrow();
  });
});

it.each([PlantHealthPage, SubstratePage, CareCalendarPage])('renders each guide tool with the standard page wrapper', (Module) => {
  const html = renderToStaticMarkup(<Module tool={{ kind: 'tool', id: 'test', status: 'available', category: 'home', icon: '', description: '', title: 'Testseite', path: '/test', module: Module }} />);
  expect(html).toContain('Testseite');
  expect(html).toContain('guide-tools');
});
