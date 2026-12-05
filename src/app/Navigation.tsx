import { useEffect, useId, useMemo, useRef, useState, type MouseEventHandler } from 'react';
import { Link, NavLink } from 'react-router';
import { IconButton } from '../components/IconButton';
import { SearchPanel } from './SearchPanel';
import { createSearchIndex } from './toolSearch';
import type { CategoryEntry, RegistryEntry } from './toolRegistryTypes';

interface NavigationItemsProps {
  entries: readonly RegistryEntry[];
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
  activeCategories: ReadonlySet<string>;
}

function CategoryBranch({ entry, ...props }: Omit<NavigationItemsProps, 'entries'> & { entry: CategoryEntry }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const active = props.activeCategories.has(entry.id);

  if (entry.children.length === 0) {
    return <NavLink className="site-navigation__link" to={entry.path} end onClick={props.onNavigate}>{entry.title}</NavLink>;
  }
  const toggle = (
    <button type="button" className="site-navigation__branch" aria-expanded={expanded} aria-controls={id} data-active={active}
      aria-label={entry.defaultChildId ? `Unterpunkte für ${entry.title}` : undefined} onClick={() => setExpanded(!expanded)}>
      {entry.defaultChildId ? null : entry.title}<span className="site-chevron" aria-hidden="true" />
    </button>
  );
  return (
    <>
      {entry.defaultChildId ? <div className="site-navigation__category">
        <NavLink className="site-navigation__link" to={entry.path} end onClick={props.onNavigate}>{entry.title}</NavLink>
        {toggle}
      </div> : toggle}
      <div className="navigation-branch" id={id} data-open={expanded} inert={!expanded}>
        <div className="navigation-branch__contents">
          {!entry.defaultChildId && <NavLink className="site-navigation__link" to={entry.path} end onClick={props.onNavigate}>Übersicht {entry.title}</NavLink>}
          <NavigationItems {...props} entries={entry.children} />
        </div>
      </div>
    </>
  );
}

function NavigationItems({ entries, ...props }: NavigationItemsProps) {
  return (
    <ul className="site-navigation__list" role="list">
      {entries.map((entry) => (
        <li key={entry.id}>
          {entry.kind === 'category' ? <CategoryBranch {...props} entry={entry} /> : (
            <NavLink className="site-navigation__link" to={entry.path} end onClick={props.onNavigate}>{entry.title}</NavLink>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Navigation({ root, current, ancestors }: { root: CategoryEntry; current?: RegistryEntry; ancestors: readonly CategoryEntry[] }) {
  const [panel, setPanel] = useState<'navigation' | 'search' | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const searchPanel = useRef<HTMLElement>(null);
  const menuId = useId();
  const searchId = useId();
  const index = useMemo(() => createSearchIndex(root), [root]);
  const activeCategories = new Set(ancestors.map(({ id }) => id));
  if (current?.kind === 'category') activeCategories.add(current.id);

  useEffect(() => {
    if (panel === 'search') searchPanel.current?.querySelector('input')?.focus();

    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setPanel(null);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && panel) {
        event.preventDefault();
        setPanel(null);
        (panel === 'search' ? searchButton : menuButton).current?.focus();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPanel('search');
        searchPanel.current?.querySelector('input')?.focus();
      }
    }

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [panel]);

  const onNavigate: MouseEventHandler<HTMLAnchorElement> = (event) => {
    if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      setPanel(null);
      menuButton.current?.focus();
    }
  };

  return (
    <div className="site-navigation" ref={container}>
      <IconButton icon="more" label="Navigation" ref={menuButton} aria-expanded={panel === 'navigation'} aria-controls={menuId}
        onClick={() => setPanel(panel === 'navigation' ? null : 'navigation')} />
      <IconButton icon="search" label="Suche" ref={searchButton} aria-expanded={panel === 'search'} aria-controls={searchId}
        aria-keyshortcuts="Control+K Meta+K" onClick={() => setPanel(panel === 'search' ? null : 'search')} />
      <nav className="site-panel" id={menuId} data-open={panel === 'navigation'} inert={panel !== 'navigation'} aria-label="Hauptnavigation">
        <NavLink className="site-navigation__home" to={root.path} end onClick={onNavigate}>{root.title}</NavLink>
        <NavigationItems entries={root.children} onNavigate={onNavigate} activeCategories={activeCategories} />
      </nav>
      <section className="site-panel" id={searchId} data-open={panel === 'search'} inert={panel !== 'search'} ref={searchPanel} aria-label="Suche">
        <SearchPanel index={index} onNavigate={() => { setPanel(null); searchButton.current?.focus(); }} />
      </section>
    </div>
  );
}

interface BreadcrumbsProps {
  ancestors: readonly CategoryEntry[];
  current: RegistryEntry;
}

export function Breadcrumbs({ ancestors, current }: BreadcrumbsProps) {
  if (ancestors.length === 0) return null;

  return (
    <nav className="breadcrumbs" aria-label="Navigationspfad">
      <ol className="breadcrumbs__list" role="list">
        {ancestors.map((ancestor) => (
          <li key={ancestor.id}><Link to={ancestor.path}>{ancestor.title}</Link></li>
        ))}
        <li aria-current="page">{current.title}</li>
      </ol>
    </nav>
  );
}
