import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { InputField } from '../components/FormFields';
import { searchTools, type createSearchIndex } from './toolSearch';

export function SearchPanel({ index, onNavigate }: { index: ReturnType<typeof createSearchIndex>; onNavigate: () => void }) {
  const listId = useId();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState(0);
  const results = searchTools(index, query);
  const active = results[position];

  return (
    <>
      <InputField
        label="Engineering-Hub durchsuchen" type="search" role="combobox" autoComplete="off"
        aria-autocomplete="list" aria-expanded={results.length > 0} aria-controls={listId}
        aria-activedescendant={active ? `${listId}-${position}` : undefined}
        placeholder="Anwendung oder Kategorie" value={query}
        onChange={(event) => { setQuery(event.currentTarget.value); setPosition(0); }}
        onKeyDown={(event) => {
          if (results.length === 0 || event.nativeEvent.isComposing) return;
          if (event.key === 'Enter' && active) {
            event.preventDefault();
            onNavigate();
            void navigate(active.entry.path);
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const next = (position + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
            setPosition(next);
            document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
          }
        }}
      />
      {query.trim() && results.length === 0 && <p className="search-empty" role="status">Keine passenden Einträge.</p>}
      <ul id={listId} className="site-navigation__list search-results" role="listbox" aria-label="Suchergebnisse" hidden={results.length === 0}>
        {results.map(({ entry, context }, index) => (
          <li role="presentation" key={entry.id}>
            <Link to={entry.path} className="search-result" id={`${listId}-${index}`} role="option" aria-selected={index === position} tabIndex={-1}
              onClick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) onNavigate(); }}>
              <strong>{entry.title}</strong>
              {context && <span>{context}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
