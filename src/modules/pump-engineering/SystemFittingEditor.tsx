import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '../../components/Button';
import { InputField, SelectField } from '../../components/FormFields';
import { componentChoices, customComponents, removeCustomComponent, subscribeComponents } from '../../hydraulics/componentLibrary';
import { addSectionFitting, fittingReferenceRange, instantiateKsbFitting, ksbFittingRecord, pipeConnectionDn } from '../../hydraulics/fittingReferenceValues';
import { ksbComponentCatalog } from '../../hydraulics/ksbComponentData';
import { ksbSelectingPumps } from '../../hydraulics/ksbRoughnessData';
import { FittingFields } from './FittingFields';
import { FittingSymbol } from './HydraulicSymbols';
import type { FittingResult, PipeResult } from './hydraulics';
import type { LossElement, PipeSegment } from './model';
import { ReferenceValue } from './PipeReferenceFields';
import { QuantityField } from './QuantityField';
import { createFitting } from './referenceData';
import { formatNumber, units } from './units';

type Category = 'valve' | 'fitting';
type PipeFittingMove = { destinations: readonly PipeSegment[]; move: (id: string, destination: string) => void };

const addLabels = { valve: '+ Armatur hinzufügen', fitting: '+ Formstück hinzufügen' };
const millimetresFirst = [...units.length].reverse();

function FittingChooser({ category, onPick }: { category: Category; onPick: (fitting: LossElement) => void }) {
  const [shown, setShown] = useState(false);
  const [query, setQuery] = useState('');
  const [removal, setRemoval] = useState<string>();
  const queryId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const own = useSyncExternalStore(subscribeComponents, customComponents, customComponents);
  const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const terms = normalize(query).trim().split(/\s+/);
  const references = ksbComponentCatalog.filter((entry) => entry.category === category && terms.every((term) =>
    normalize(entry.label + ' ' + (entry.geometry ?? '')).includes(term)));

  const saved = own.filter((entry) => (entry.componentCategory ?? (entry.kind.match(/^(gate|stop|ball|check|butterfly|control|globe)/) ? 'valve' : 'fitting')) === category
    && terms.every((term) => normalize(entry.name).includes(term)));
  const fallback = componentChoices([], query).filter((entry) => entry.id !== 'custom'
    && (category === 'valve' ? entry.category === 'Ventile' : entry.category !== 'Ventile'));

  useEffect(() => {
    if (shown) searchInput.current?.focus();
  }, [shown]);

  function close() {
    setShown(false);
    setRemoval(undefined);
    setQuery('');
    trigger.current?.focus();
  }

  function pick(fitting: LossElement) {
    onPick({ ...fitting, componentCategory: category });
    close();
  }

  return <div className="pump-reference-fields">
    <Button ref={trigger} variant="secondary" aria-expanded={shown} aria-controls={shown ? queryId : undefined}
      onClick={() => shown ? close() : setShown(true)}>{addLabels[category]}</Button>
    {shown && <div id={queryId} className="pump-reference-fields pump-fitting-options" onKeyDown={(event) => {
      if (event.key === 'Escape') { event.stopPropagation(); close(); }
    }}>
      <InputField ref={searchInput} label="Bauteile suchen" type="search" value={query}
        onChange={(event) => setQuery(event.currentTarget.value)} />
      <div className="pump-fitting-options-list">
        {references.map((entry) => <Button key={entry.id} variant="secondary" onClick={() => pick(instantiateKsbFitting(entry))}>{entry.label}</Button>)}
        {saved.map((entry) => <div key={entry.id} className="pump-actions">
          <Button variant="secondary" onClick={() => {
            const choice = componentChoices([entry], '').find(({ id }) => id === entry.id);
            if (choice) pick(choice.instantiate());
          }}>{entry.name} · Eigene Vorlage</Button>
          {removal === entry.id ? <>
            <Button variant="secondary" onClick={() => { removeCustomComponent(entry.id); setRemoval(undefined); }}>Vorlage entfernen</Button>
            <Button variant="secondary" onClick={() => setRemoval(undefined)}>Abbrechen</Button>
          </> : <Button variant="secondary" onClick={() => setRemoval(entry.id)} aria-label={'Vorlage ' + entry.name + ' verwalten'}>Verwalten</Button>}
        </div>)}
        {fallback.map((entry) => <Button key={entry.id} variant="secondary" onClick={() => pick(entry.instantiate())}>{entry.label}</Button>)}
      </div>
      {!references.length && !fallback.length && !saved.length && <p className="field-description">Keine passenden Bauteile.</p>}
      <Button variant="secondary" onClick={() => pick({ ...createFitting(), name: 'Benutzerdefiniertes Bauteil' })}>Benutzerdefiniertes Bauteil</Button>
    </div>}
  </div>;
}

function FittingRow({ fitting, pipe, adjacentPipe, result, onChange, onRemove, fittingMove, open }: {
  fitting: LossElement; pipe: PipeSegment; adjacentPipe?: PipeSegment; result?: FittingResult; onChange: (next: LossElement) => void;
  onRemove: () => void; fittingMove?: PipeFittingMove; open: boolean;
}) {
  const reference = ksbFittingRecord(fitting);
  const range = fittingReferenceRange(fitting, pipe, adjacentPipe);
  const zeta = result?.zeta ?? (fitting.method === 'zeta' ? (fitting.value ?? range?.max) : undefined);
  const isLinked = reference && fitting.method === 'zeta' && fitting.value === undefined && zeta !== undefined;
  const inheritedDn = pipeConnectionDn(pipe);
  const connectionDn = fitting.connectionDn ?? inheritedDn;
  const names = reference?.byDn ? Object.keys(reference.byDn).map(Number) : [];
  const needsDn = reference?.byDn && (connectionDn === undefined || !reference.byDn[connectionDn]);
  const count = fitting.count;
  const title = fitting.name.trim() || 'Bauteil';
  const field = 'fitting.' + fitting.id;
  const countValid = count !== undefined && Number.isSafeInteger(count) && count > 0;
  const changeCount = (next: number) => onChange({ ...fitting, count: next });

  return <div className="pump-fitting-row">
    <div className="pump-fitting-summary">
      <span className="fitting-catalog-symbol"><FittingSymbol kind={fitting.kind} /></span>
      <span className="pump-fitting-name"><strong>{title}</strong>
        {!fitting.enabled && <small>Deaktiviert</small>}
        {isLinked ? <ReferenceValue>ζ {formatNumber(zeta)}</ReferenceValue>
          : zeta !== undefined ? <small>ζ {formatNumber(zeta)}{reference && ' · manuell'}</small>
            : <small>{fitting.method === 'zeta' ? 'ζ ausstehend' : 'Verlustansatz in den Details'}</small>}
      </span>
      <div className="pump-fitting-quantity" aria-label={'Anzahl ' + title} role="group">
        <Button variant="secondary" aria-label={title + ' Anzahl reduzieren'} disabled={!countValid || count <= 1} onClick={() => changeCount((count ?? 1) - 1)}>−</Button>
        <span>{countValid ? count : '–'}</span>
        <Button variant="secondary" aria-label={title + ' Anzahl erhöhen'} disabled={count === Number.MAX_SAFE_INTEGER} onClick={() => changeCount(countValid ? count + 1 : 1)}>+</Button>
      </div>
    </div>
    {needsDn && fitting.value === undefined && <SelectField label={'Anschlussnennweite ' + title} value={fitting.connectionDn ?? ''}
      error={connectionDn !== undefined ? 'Für diese Nennweite ist kein KSB-Wert hinterlegt.' : undefined}
      onChange={(event) => onChange({ ...fitting, connectionDn: event.currentTarget.value ? Number(event.currentTarget.value) : undefined })}>
      <option value="">Nennweite wählen</option>
      {names.map((dn) => <option value={dn} key={dn}>DN {dn}</option>)}
    </SelectField>}
    <details className="pump-disclosure" open={open || undefined}>
      <summary>Details · {title}</summary>
      <div className="pump-reference-fields">
        {reference ? <>
          <p className="field-description">{reference.condition}{reference.geometry && ' ' + reference.geometry}
            {reference.form !== undefined && ' Bauform ' + reference.form + '.'}</p>
          {range && <p className="field-description">KSB-Referenz ζ {formatNumber(range.min)}{range.min !== range.max && '–' + formatNumber(range.max)}.</p>}
          {reference.byDn && <SelectField label="Anschlussnennweite DN" value={fitting.connectionDn ?? ''}
            onChange={(event) => onChange({ ...fitting, connectionDn: event.currentTarget.value ? Number(event.currentTarget.value) : undefined })}>
            <option value="">{inheritedDn !== undefined ? 'Verknüpft · DN ' + inheritedDn : 'Nennweite wählen'}</option>
            {names.map((dn) => <option value={dn} key={dn}>DN {dn}</option>)}
          </SelectField>}
          {reference.transition && <QuantityField label="Austrittsquerschnitt" field={field + '.outletArea'} units={units.area} value={fitting.outletArea}
            description="Bei eindeutiger Fortsetzung wird der folgende Rohrquerschnitt übernommen."
            onValue={(outletArea) => onChange({ ...fitting, outletArea })} />}
          <QuantityField label="Verlustbeiwert ζ manuell überschreiben" field={field + '.value'} value={fitting.value} onValue={(value) => onChange({ ...fitting, value })} />
          {fitting.value !== undefined && <Button variant="secondary" onClick={() => onChange({ ...fitting, value: undefined })}>KSB-Referenzwert wiederherstellen</Button>}
          <SelectField label="Bezugsquerschnitt" value={fitting.reference}
            onChange={(event) => onChange({ ...fitting, reference: event.currentTarget.value as LossElement['reference'], referenceSize: undefined })}>
            <option value="pipe">Rohrinnendurchmesser des Abschnitts</option>
            <option value="diameter">Eigener Bezugsdurchmesser</option><option value="area">Eigener Bezugsquerschnitt</option>
          </SelectField>
          {reference.byDn && inheritedDn !== undefined && fitting.connectionDn !== undefined
            && fitting.connectionDn !== inheritedDn && fitting.reference === 'pipe'
            && <p className="field-error">Die Anschlussnennweiten unterscheiden sich. Gib einen eigenen Bezugsquerschnitt ein.</p>}
          {fitting.reference !== 'pipe' && <QuantityField label={fitting.reference === 'diameter' ? 'Bezugsdurchmesser' : 'Bezugsquerschnitt'}
            units={fitting.reference === 'diameter' ? millimetresFirst : units.area} field={field + '.referenceSize'}
            value={fitting.referenceSize} onValue={(referenceSize) => onChange({ ...fitting, referenceSize })} />}
          {result && <p className="field-description">Bezugsgeschwindigkeit {formatNumber(result.velocity)} m/s · Bezugsquerschnitt {formatNumber(result.referenceArea * 10000)} cm².</p>}
          <InputField label="Bauteil aktiviert" type="checkbox" checked={fitting.enabled}
            onChange={(event) => onChange({ ...fitting, enabled: event.currentTarget.checked })} />
          <a href={ksbSelectingPumps.url + '#page=' + reference.page} target="_blank" rel="noreferrer">KSB, S. {reference.page}, Tabelle {reference.table}</a>
        </> : <FittingFields compact sectionDetails fitting={fitting} result={result} onChange={onChange} />}
        {fittingMove && fittingMove.destinations.length > 0 && <SelectField label="Bauteil in Rohrabschnitt verschieben" value=""
          onChange={(event) => { if (event.currentTarget.value) fittingMove.move(fitting.id, event.currentTarget.value); }}>
          <option value="">Zielabschnitt auswählen</option>
          {fittingMove.destinations.map((destination) => <option key={destination.id} value={destination.id}>{destination.name || 'Rohrabschnitt'}</option>)}
        </SelectField>}
        <Button variant="secondary" aria-label={title + ' entfernen'} onClick={onRemove}>Bauteil entfernen</Button>
      </div>
    </details>
  </div>;
}

export function SystemFittingEditor({ pipe, adjacentPipe, result, onChange, fittingMove }: {
  pipe: PipeSegment; adjacentPipe?: PipeSegment; result?: PipeResult; onChange: (pipe: PipeSegment) => void; fittingMove?: PipeFittingMove;
}) {
  const [addedId, setAddedId] = useState<string>();

  function add(fitting: LossElement) {
    setAddedId(fitting.kind === 'custom' ? fitting.id : undefined);
    onChange({ ...pipe, fittings: addSectionFitting(pipe.fittings, fitting) });
  }

  return <div className="pump-reference-fields" data-fitting-editor tabIndex={-1}>
    {pipe.fittings.length === 0 && <p className="field-description">Diesem Abschnitt sind noch keine Armaturen oder Formstücke zugeordnet.</p>}
    {pipe.fittings.map((fitting) => <FittingRow key={fitting.id} fitting={fitting} pipe={pipe} adjacentPipe={adjacentPipe}
      result={result?.fittings.find(({ id }) => id === fitting.id)} open={fitting.id === addedId} fittingMove={fittingMove}
      onChange={(changed) => onChange({ ...pipe, fittings: pipe.fittings.map((item) => item.id === changed.id ? changed : item) })}
      onRemove={() => onChange({ ...pipe, fittings: pipe.fittings.filter(({ id }) => id !== fitting.id) })} />)}
    <div className="pump-fitting-choices">
      <FittingChooser category="valve" onPick={add} />
      <FittingChooser category="fitting" onPick={add} />
    </div>
  </div>;
}
