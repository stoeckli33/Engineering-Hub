import { resolveGeodeticElevation } from '../../hydraulics/elevation';
import type { SystemResult } from './hydraulics';
import type { HydraulicProject } from './model';
import { finite } from './specialHydraulics';
import { gravity } from './units';

export function headContributions(project: HydraulicProject, result: SystemResult) {
  const sideById = new Map(project.pipes.map(({ id, side }) => [id, side]));
  const getSideLoss = (suction: boolean) => {
    const pipes = result.pipes.filter(({ id }) => (sideById.get(id) === 'suction') === suction);
    return {
      pipe: pipes.reduce((sum, { pipeLossHead }) => sum + pipeLossHead, 0),
      fittings: pipes.reduce((sum, { fittings }) => sum + fittings.reduce((total, item) => total + item.lossHead, 0), 0),
    };
  };
  const suction = getSideLoss(true);
  const discharge = getSideLoss(false);
  const contributions = [
    { label: 'Geodätische Höhe', value: result.geodeticHead, series: 'staticHead' },
    { label: 'Druckhöhendifferenz', value: result.pressureHead, series: 'dynamicHead' },
    { label: 'Geschwindigkeitshöhendifferenz', value: result.velocityHead, series: 'pump' },
  ];
  const lumped = result.lumpedSuctionHead ?? 0;
  if (project.resistance.mode === 'sections' && result.modelledLossHead !== undefined) {
    if (result.lumpedSuctionHead === undefined) {
      contributions.push({ label: 'Rohrreibung · Saugseite', value: suction.pipe, series: 'suction' },
        { label: 'Einzelverluste · Saugseite', value: suction.fittings, series: 'suction' });
    } else {
      contributions.push({ label: 'Pauschaler Saugverlust', value: lumped, series: 'suction' });
    }
    contributions.push({ label: 'Rohrreibung · Druck-/Zwischenleitung', value: discharge.pipe, series: 'discharge' },
      { label: 'Einzelverluste · Druck-/Zwischenleitung', value: discharge.fittings, series: 'discharge' });
    const difference = result.lossHead - result.modelledLossHead;
    if (Math.abs(difference) > Math.max(Math.abs(result.modelledLossHead), Math.abs(result.lossHead)) * 8 * Number.EPSILON) {
      contributions.push({ label: 'Korrektur auf bilanzierte Verlusthöhe', value: difference, series: 'fittings' });
    }
  } else {
    contributions.push({ label: 'Gesamte Verlusthöhe', value: result.lossHead, series: 'fittings' });
  }
  let current = 0;
  return [...contributions.map(({ label, value, series }) => {
    const start = current;
    current += value;
    return { label, value, series, start, end: current };
  }), { label: 'Gesamte Anlagenförderhöhe', value: result.head, series: 'head', start: 0, end: result.head }];
}

interface ProfileStation {
  label: string;
  short: string;
  total: number;
  elevation?: number;
  velocityHead?: number;
  hydraulicHead?: number;
  pressureHead?: number;
  friction?: number;
  fittings?: number;
}

export function pressureStations(project: HydraulicProject, result: SystemResult | undefined): ProfileStation[] {
  if (!result?.inlet || !result.outlet) return [];
  const station = (label: string, short: string, total: number, velocity: number | undefined, elevation?: number,
    friction?: number, fittings?: number): ProfileStation => {
    const velocityHead = finite(velocity) ? velocity ** 2 / (2 * gravity) : undefined;
    const hydraulicHead = velocityHead === undefined ? undefined : total - velocityHead;
    return { label, short, total, velocityHead, hydraulicHead, elevation, friction, fittings,
      pressureHead: finite(elevation) && finite(hydraulicHead) ? hydraulicHead - elevation : undefined };
  };
  const inlet = result.inlet;
  const outlet = result.outlet;
  const data = [station('Eintritt', 'E', inlet.totalHead, inlet.velocity, inlet.elevation)];
  if (project.resistance.mode === 'sections' && result.modelledLossHead === result.lossHead && result.lumpedSuctionHead === undefined) {
    const geometry = resolveGeodeticElevation(project);
    const pipes = new Map(project.pipes.map((pipe) => [pipe.id, pipe]));
    const pumpAt = result.pipes.findIndex(({ id }) => pipes.get(id)?.side !== 'suction');
    let total = inlet.totalHead;
    for (const [index, pipe] of result.pipes.entries()) {
      const elevation = geometry.pipeElevations.get(pipe.id);
      if (index === pumpAt) {
        // Energy increases at the pump. Static head at the pump needs a known flange area.
        const z = geometry.suctionFlangeElevation;
        data.push(station('Pumpe · davor', 'P−', total, undefined, z));
        total += result.head;
        data.push(station('Pumpe · danach', 'P+', total, undefined));
      }
      data.push(station(pipe.name + ' · Anfang', (index + 1) + 'a', total, pipe.velocity, elevation?.start));
      total -= pipe.lossHead;
      data.push(station(pipe.name + ' · Ende', (index + 1) + 'e', total, pipe.velocity, elevation?.end,
        pipe.pipeLossHead, pipe.fittings.reduce((sum, fitting) => sum + fitting.lossHead, 0)));
    }
    if (pumpAt < 0 && result.pipes.length) {
      data.push(station('Pumpe · davor', 'P−', total, undefined, geometry.suctionFlangeElevation));
      data.push(station('Pumpe · danach', 'P+', total + result.head, undefined));
    }
  }
  data.push(station('Austritt', 'A', outlet.totalHead, outlet.velocity, outlet.elevation));
  return data;
}

export function relativeHeights(values: readonly (number | undefined)[], top: number, bottom: number) {
  const known = values.filter(finite);
  const min = Math.min(...known);
  const max = Math.max(...known);
  const span = max - min;
  return values.map((value) => finite(value) && finite(span) && span > 0 ? bottom - (value - min) / span * (bottom - top) : (bottom + top) / 2);
}
