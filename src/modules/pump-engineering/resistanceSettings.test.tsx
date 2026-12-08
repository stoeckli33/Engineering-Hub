import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { hasBranchingConnections } from './hydraulics';
import { createPipe } from './model';
import { duplicatePipe, pipeOrderConflicts, positionPipe } from './pipeOrder';
import { createProject } from './projectDefaults';
import { createFitting } from './referenceData';
import { ResistanceSettings } from './ResistanceEditor';
import { resistanceFormulas } from './resistanceFormulas';

describe('Berechnungseinstellungen', () => {
  it('ordnet Anlagenbild, Modell, Formeln, Rohrnetz, Liste und Saugoption an', () => {
    const project = createProject();
    project.pipes = [createPipe()];
    const html = renderToStaticMarkup(<ResistanceSettings project={project} onChange={() => undefined} />);
    const parts = [
      '<section class="technical-visual" data-visual="installation"',
      '>Verlustberechnung</label>',
      '>Formeln &amp; Beschreibung</h4>',
      '<section class="technical-visual" data-visual="pipeOrder"',
      '<details class="pump-disclosure"><summary>Rohrabschnittsliste</summary>',
      'Rohrabschnitt hinzufügen',
      '>Armaturen und Formstücke bearbeiten</button>',
      '<details class="pump-disclosure"><summary>Alternatives Widerstandsmodell',
    ];
    let previous = -1;
    for (const part of parts) {
      const index = html.indexOf(part);
      expect(index, part).toBeGreaterThan(previous);
      previous = index;
    }
    expect(html).not.toContain('Saugseitiger Verlust in %');
    expect(html).not.toContain('Ergänzungen zu den Widerstandsformeln');
  });

  it('zeigt die Formeln des aktiven Verlustmodells', () => {
    const detailed = resistanceFormulas({ mode: 'sections', points: [], suctionPercent: 10, suctionPercentEnabled: false });
    expect(detailed.map(({ id }) => id)).toEqual(['resistance-flow', 'friction', 'resistance-loss', 'resistance-pressure']);
    expect(resistanceFormulas({ mode: 'sections', points: [], suctionPercent: 10 }).some(({ id }) => id === 'resistance-suction')).toBe(true);
    expect(resistanceFormulas({ mode: 'quadratic', points: [] }).map(({ id }) => id)).toEqual(['resistance-quadratic', 'resistance-pressure']);
    expect(resistanceFormulas({ mode: 'table', points: [] }).map(({ id }) => id)).toEqual(['resistance-table', 'resistance-pressure']);
    const manual = resistanceFormulas({ mode: 'sections', points: [] }, [{ ...createPipe(), frictionMode: 'manual', frictionFactor: 0.025 }]);
    expect(manual.find(({ id }) => id === 'friction')?.equations).toEqual(['λ = λ_vorgegeben']);
  });
});

describe('Reihenfolge und Duplikation von Rohrabschnitten', () => {
  it('verschiebt den Abschnitt samt Armatur und bestehenden Knoten auf die andere Pumpenseite', () => {
    const fitting = createFitting();
    const suction = { ...createPipe(), side: 'suction' as const, startNode: 'A', endNode: 'B', fittings: [fitting] };
    const discharge = { ...createPipe(), startNode: 'B', endNode: 'C' };
    const sections = positionPipe([suction, discharge], suction.id, 'discharge', discharge.id);
    expect(sections.map(({ id, side }) => [id, side])).toEqual([[suction.id, 'discharge'], [discharge.id, 'discharge']]);
    expect(sections[0]).toMatchObject({ startNode: 'A', endNode: 'B', fittings: [fitting] });
    expect(pipeOrderConflicts(sections).size).toBe(0);
    const reversed = positionPipe(sections, discharge.id, 'discharge', suction.id);
    expect(pipeOrderConflicts(reversed)).toEqual(new Set([discharge.id, suction.id]));
  });

  it('erhält erkennbare Gabelungen der benannten Knoten', () => {
    const first = { ...createPipe(), startNode: 'A', endNode: 'B' };
    const second = { ...createPipe(), startNode: 'A', endNode: 'C' };
    expect(hasBranchingConnections([first, second])).toBe(true);
    expect(pipeOrderConflicts([first, second]).size).toBe(0);
  });

  it('kopiert Geometrie, Rauigkeit, Anzahl und Verlustwert mit neuen IDs und freien Knoten', () => {
    const original = {
      ...createPipe(), name: 'Saugrohr', side: 'suction' as const, startNode: 'A', endNode: 'B', startElevation: 3, endElevation: 1,
      diameter: 0.15, roughness: 0.002, length: 11, fittings: [{ ...createFitting(), count: 3, value: 0.45 }],
    };
    const copy = duplicatePipe(original);
    expect(copy.id).not.toBe(original.id);
    expect(copy.fittings[0].id).not.toBe(original.fittings[0].id);
    expect(copy).toMatchObject({
      name: 'Saugrohr (Kopie)', side: 'suction', startNode: '', endNode: '', elevationChange: -2,
      diameter: 0.15, roughness: 0.002, length: 11, fittings: [{ count: 3, value: 0.45 }],
    });
    expect(copy.startElevation).toBeUndefined();
    expect(copy.endElevation).toBeUndefined();
    expect(original).toMatchObject({ startNode: 'A', endNode: 'B', startElevation: 3, endElevation: 1 });
  });
});
