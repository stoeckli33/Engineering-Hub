import type { ReactNode } from 'react';
import { Cabinet } from './Cabinet';
import type { PlantReport } from './plantReport';
import { SHELF_LABELS } from './profiles';

const numberFormat = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat('de-CH', { dateStyle: 'short', timeZone: 'UTC' });

function measure(value?: number) {
  return value === undefined || !Number.isFinite(value) ? '–' : numberFormat.format(value);
}

function range(values?: readonly number[]) {
  return values?.length ? `${measure(values[0])}–${measure(values.at(-1))}` : '–';
}

function PrintTable({ columns, rows, className }: { columns: readonly string[]; rows: readonly (readonly ReactNode[])[]; className?: string }) {
  return <table className={className}>
    <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell ?? '–'}</td>)}</tr>)}</tbody>
  </table>;
}

export function PlantPrintReport({ report }: { report: PlantReport }) {
  return <article className="plant-guide-print-report">
    <header>
      <h1>Meine Pflanzenvitrine</h1>
      <p>{report.dateLabel} · {report.plants.length} {report.plants.length === 1 ? 'Pflanze' : 'Pflanzen'}</p>
    </header>
    <div className="plant-print-configuration">
      <div className="plant-print-cabinet" aria-hidden="true">
        <Cabinet data={report.cabinet} onSelect={() => undefined} onMove={() => undefined} />
      </div>
      <div>
        <h2>Vitrinenkonfiguration</h2>
        <PrintTable columns={['Fach / Lampe', 'Höhe (cm)', 'Klima / Beleuchtung']}
          rows={report.settings.map((row) => {
            const [kind, name, , height, shelf, duration, temperature, humidity, airflow, points] = row;
            const climate = [temperature !== undefined && `${measure(temperature)} °C`, humidity !== undefined && `${measure(humidity)} % rF`,
              airflow && `Luftzirkulation ${airflow.toLowerCase()}`].filter(Boolean).join(' · ');
            const fixtures = [shelf, duration !== undefined && `${measure(duration)} h/Tag`, points !== undefined && `${points} Messpunkte`].filter(Boolean).join(' · ');
            return [name, measure(height), (kind === 'Etage' ? climate : fixtures) || '–'];
          })} />
      </div>
    </div>
    <h2>Pflanzenübersicht und Lichtversorgung</h2>
    {report.plants.length === 0 ? <p>Die Vitrine ist leer.</p> : <PrintTable
      columns={['Pflanze', 'Etage', 'Höhe (cm)', 'Abstand (cm)', 'PPFD (µmol/m²/s)', 'Ziel-PPFD', 'DLI (mol/m²/Tag)', 'Ziel-DLI']}
      rows={report.plants.map(({ plant, name, colour, light, ppfdTarget, dliTarget, targetQuality }) => [
        <span><span className="plant-print-dot" style={{ background: colour }} aria-hidden="true" />{name}</span>,
        SHELF_LABELS[plant.shelf], measure(plant.heightCm), measure(light.distanceCm),
        light.ppfd === undefined ? '–' : `${measure(light.ppfd)}${light.ppfdSource === 'calibration' ? '' : ' *'}`,
        `${range(ppfdTarget)}${ppfdTarget && targetQuality === 'estimated' ? ' †' : ''}`, measure(light.dli),
        `${range(dliTarget)}${dliTarget && targetQuality === 'estimated' ? ' †' : ''}`,
      ])} />}
    {report.plants.some(({ light }) => light.ppfd !== undefined && light.ppfdSource !== 'calibration') && <p>* Geschätzte PPFD.</p>}
    {report.plants.some(({ targetQuality, ppfdTarget, dliTarget }) => targetQuality === 'estimated' && (ppfdTarget || dliTarget))
      && <p>† Geschätzter Lichtzielbereich.</p>}
    {report.plants.some(({ profile }) => profile) && <>
      <h2>Pflanzeneigenschaften und Pflege</h2>
      <PrintTable className="plant-print-care" columns={['Pflanze', 'Botanischer Name', 'Licht und Luftfeuchtigkeit', 'Bewässerung und Pflege']}
        rows={report.plants.flatMap(({ name, profile }) => profile ? [
          [name, profile.scientificName, [profile.light, profile.humidity].filter(Boolean).join(' '), [profile.watering, profile.tip].filter(Boolean).join(' ')],
        ] : [])} />
    </>}
    <h2>Offene Pflegeaufgaben</h2>
    {report.tasks.length ? <PrintTable columns={['Pflanze', 'Aufgabe', 'Termin', 'Priorität']}
      rows={report.sheets[4].rows.map(([name, task, dueOn, priority]) =>
        [name, task, typeof dueOn === 'string' ? dateFormat.format(new Date(`${dueOn}T00:00:00Z`)) : undefined, priority])} />
      : <p>Keine offenen Pflegeaufgaben.</p>}
    <h2>Quellen</h2>
    <ul>{report.sources.map(({ label, url, license }) => <li key={url}>{label} · <a href={url}>{url}</a>{license && ` · ${license}`}</li>)}</ul>
  </article>;
}
