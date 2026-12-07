import { useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '../../components/Button';
import { InputField, SelectField } from '../../components/FormFields';
import { componentChoices, customComponents, removeCustomComponent, saveCustomComponent, subscribeComponents } from '../../hydraulics/componentLibrary';
import type { LossElement } from './model';
import { FittingSymbol } from './HydraulicSymbols';

export function ComponentPicker({ onPick, action = 'Einbau hinzufügen', summary = 'Bauteil hinzufügen' }: {
  onPick: (fitting: LossElement) => void; action?: string; summary?: string;
}) {
  const own = useSyncExternalStore(subscribeComponents, customComponents, customComponents);
  const [query, setQuery] = useState('');
  const [id, setId] = useState('custom');
  const [remove, setRemove] = useState(false);
  const [message, setMessage] = useState('');
  const details = useRef<HTMLDetailsElement>(null);
  const options = componentChoices(own, query);
  const choice = options.find((item) => item.id === id) ?? (query ? options[0] : undefined);
  const isOwn = own.some((item) => item.id === choice?.id);
  const categories = [...new Set(options.map(({ category }) => category))];
  return <details ref={details} className="pump-disclosure">
    <summary>{summary}</summary>
    <div className="pump-stack">
      <InputField label="Bauteile suchen" type="search" value={query} onChange={(event) => { setQuery(event.currentTarget.value); setRemove(false); }} />
      <SelectField label="Bauteil aus dem Katalog" value={choice?.id ?? ''} onChange={(event) => { setId(event.currentTarget.value); setRemove(false); }}>
        <option value="">{options.length ? 'Bauteil wählen' : 'Keine passenden Bauteile'}</option>
        {categories.map((category) => <optgroup key={category} label={category}>
          {options.filter((item) => item.category === category).map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </optgroup>)}
      </SelectField>
      {choice && <p className="field-description">{choice.description}</p>}
      <div className="pump-actions">
        {choice && <span className="fitting-catalog-symbol"><FittingSymbol kind={choice.symbol} /></span>}
        <Button disabled={!choice} variant="secondary" onClick={() => {
          if (!choice) return;
          onPick(choice.instantiate());
          setRemove(false);
          if (details.current) details.current.open = false;
        }}>{action}</Button>
        {isOwn && <Button variant="secondary" onClick={() => setRemove(true)}>Aus eigener Bibliothek entfernen</Button>}
        {remove && choice && <>
          <Button variant="secondary" onClick={() => {
            setMessage(removeCustomComponent(choice.id) ? 'Eigene Vorlage entfernt.' : 'Die Bibliothek konnte nicht gespeichert werden.');
            setRemove(false);
          }}>Vorlage entfernen</Button>
          <Button variant="secondary" onClick={() => setRemove(false)}>Abbrechen</Button>
        </>}
      </div>
      {message && <p role="status" className="field-description">{message}</p>}
    </div>
  </details>;
}

export function SaveComponent({ fitting }: { fitting: LossElement }) {
  const [message, setMessage] = useState('');
  return <div className="pump-stack">
    <Button variant="secondary" disabled={!fitting.name.trim()} onClick={() => setMessage(saveCustomComponent(fitting, fitting.name)
      ? 'Als separate Vorlage in der eigenen Bibliothek gespeichert.' : 'Die Vorlage konnte nicht gespeichert werden.')}>Als eigenes Bauteil speichern</Button>
    {message && <p role="status" className="field-description">{message}</p>}
  </div>;
}
