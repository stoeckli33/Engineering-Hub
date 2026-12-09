import { useEffect, useRef, useState } from 'react';
import type { ToolModuleProps } from '../../app/toolRegistryTypes';
import { Button } from '../../components/Button';
import { InputField, SelectField } from '../../components/FormFields';
import { ToolPage } from '../../pages/ToolPage';
import { calendarToday, careTaskLabel, careTasks, completeCare, groupCareTasks, planNewPlants, setReservoir,
  updateCarePlan, updateStoredCare, type CareData, type CareTask } from './careCalendar';
import { readCabinet } from './persistence';
import { usePlantCatalog } from './plantCatalogStorage';
import { plantColour } from './placement';
import { getPlantProfile } from './profiles';
import './guide-tools.css';

const groups = { overdue: 'Überfällig', today: 'Heute fällig', upcoming: 'Nächste sieben Tage', later: 'Kommende Aufgaben' } as const;
const priority = { high: 'Hoch', normal: 'Normal', low: 'Niedrig' } as const;
const formatter = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeZone: 'UTC' });
const displayDate = (value: string) => formatter.format(new Date(`${value}T00:00:00Z`));

function Task({ task, color, onDone, onChange, disabled }: { task: CareTask; color?: string; onDone: () => void;
  onChange: (dueOn: string, interval: number) => void; disabled: boolean }) {
  const [open, toggle] = useState(false);
  const [date, setDate] = useState(task.dueOn);
  const [interval, setIntervalDays] = useState(String(task.interval));

  return <li className="guide-task">
    <div className="guide-task-title">
      <h4>{task.label}</h4>
      <p className="field-description">{color && <span className="guide-colour-dot" style={{ background: color }} />}{task.plantName ?? 'Vitrine'} · <time dateTime={task.dueOn}>{displayDate(task.dueOn)}</time>{' · '}
        <span data-priority={task.priority}>{priority[task.priority]}</span></p>
    </div>
    <div className="guide-actions">
      <Button variant="secondary" disabled={disabled} aria-expanded={open} onClick={() => toggle(!open)}>Plan ändern</Button>
      <Button variant="secondary" disabled={disabled} onClick={onDone}>Erledigt</Button>
    </div>
    {open && <form className="guide-task-edit" onSubmit={(event) => {
      event.preventDefault();
      onChange(date, Number(interval));
      toggle(false);
    }}>
      <p className="field-description">{task.description}</p>
      <InputField type="date" label="Fällig am" value={date} required min="1900-01-01" max="9999-12-31"
        onChange={({ currentTarget }) => setDate(currentTarget.value)} />
      <InputField type="number" label="Prüfintervall [Tage]" value={interval} required min={1} max={3650} step={1}
        onChange={({ currentTarget }) => setIntervalDays(currentTarget.value)} />
      <Button type="submit" disabled={disabled}>Speichern</Button>
    </form>}
  </li>;
}

export function CareCalendarPage({ tool }: ToolModuleProps) {
  usePlantCatalog();
  const [{ plants }] = useState(readCabinet);
  const [data, setData] = useState<CareData>();
  const [message, setMessage] = useState<string>();
  const [filter, setFilter] = useState('');
  const [writing, setWriting] = useState(false);
  const pending = useRef(false);
  const day = calendarToday();
  const loading = !data && !message;

  useEffect(() => {
    let cancelled = false;
    void updateStoredCare((stored) => planNewPlants(stored, plants)).then((planned) => {
      if (!cancelled) setData(planned);
    }).catch(() => { if (!cancelled) setMessage('Der Browser konnte den Pflegekalender nicht laden.'); });
    return () => { cancelled = true; };
  }, [plants]);

  async function commit(change: (current: CareData) => CareData, confirmation: string) {
    if (!data || pending.current) return;
    pending.current = true;
    setWriting(true);
    try {
      const updated = await updateStoredCare(change);
      setData(updated);
      setMessage(confirmation);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Die Änderung konnte nicht gespeichert werden.');
    } finally {
      pending.current = false;
      setWriting(false);
    }
  }

  const includes = ({ plantId }: { plantId?: string }) => filter === '' || (filter === 'cabinet' ? plantId === undefined : plantId === filter.slice(6));
  const tasks = data ? careTasks(data, plants, day) : [];
  const buckets = groupCareTasks(tasks.filter(includes), day);
  const history = data?.history.filter(includes).sort((a, b) => b.completedOn.localeCompare(a.completedOn)).slice() ?? [];
  const selectedPlant = plants.find(({ id }) => filter === `plant:${id}`);
  const requiresReservoir = tasks.some(({ kind, plantId }) => kind === 'reservoir' && plantId === selectedPlant?.id);
  const colorOf = (id: string | undefined) => {
    const plant = plants.find((item) => item.id === id);
    return plant ? plantColour(plant.species) : undefined;
  };

  return <ToolPage title={tool.title} description={tool.description} className="guide-tools" slots={{
    inputs: <div className="guide-tool-stack">
      <SelectField label="Pflanze oder Vitrine" value={filter} onChange={({ currentTarget }) => setFilter(currentTarget.value)}>
        <option value="">Alle Aufgaben</option><option value="cabinet">Vitrine</option>
        {plants.map((plant) => <option key={plant.id} value={`plant:${plant.id}`}>{plant.name || getPlantProfile(plant.species).name}</option>)}
      </SelectField>
      {selectedPlant && <label className="guide-inline-check"><input type="checkbox" checked={requiresReservoir} disabled={!data || writing}
        onChange={({ currentTarget }) => { const enabled = currentTarget.checked; void commit((previous) => setReservoir(previous, selectedPlant.id, enabled), 'Reservoirkontrolle angepasst.'); }} />
        Pflanze mit Wasserreservoir</label>}
      <p className="field-description">Die Termine erinnern an Kontrollen. Bewässere nach Zustand des Substrats und der Pflanze.</p>
      {(loading || message) && <p role="status" className="field-description">{loading ? 'Pflegekalender wird geladen.' : message}</p>}
    </div>,
    results: data && <div className="guide-tool-stack">
      {(Object.keys(groups) as (keyof typeof groups)[]).map((group) => <details key={group} className="guide-disclosure" open={group === 'overdue' || group === 'today' || undefined}>
        <summary>{groups[group]} <span>{buckets[group].length}</span></summary>
        {buckets[group].length ? <ul className="guide-task-list">
          {buckets[group].map((task) => <Task key={`${task.id}-${task.dueOn}-${task.interval}`} task={task} color={colorOf(task.plantId)} disabled={writing}
            onDone={() => void commit((previous) => completeCare(previous, task, day), 'Aufgabe erledigt und gespeichert.')}
            onChange={(dueOn, interval) => void commit((previous) => updateCarePlan(previous, task.id, { dueOn, interval }), 'Pflegeplan gespeichert.')} />)}
        </ul> : <p className="field-description">Keine Aufgaben.</p>}
      </details>)}
      <details className="guide-disclosure"><summary>Erledigte Aufgaben <span>{history.length}</span></summary>
        {history.length ? <ul className="guide-task-list">
          {history.map((entry) => { const color = colorOf(entry.plantId); return <li className="guide-task" key={entry.id}>
            <p>{careTaskLabel(entry.kind)} · {color && <span className="guide-colour-dot" style={{ background: color }} />}{entry.plantName ?? 'Vitrine'}</p>
            <time dateTime={entry.completedOn}>{displayDate(entry.completedOn)}</time>
          </li>; })}
        </ul> : <p className="field-description">Noch keine erledigten Aufgaben.</p>}
      </details>
    </div>,
    sources: <p><a href="https://www.rhs.org.uk/plants/types/houseplants/growing-guide" rel="noreferrer" target="_blank">RHS · Zimmerpflanzenpflege</a>{' · '}
      <a href="https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/watering-houseplants" rel="noreferrer" target="_blank">University of Minnesota Extension · Bewässerung</a></p>,
  }} />;
}
