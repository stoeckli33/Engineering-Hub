import { useRef, type MouseEventHandler } from 'react';
import { Link, NavLink } from 'react-router';
import type { CategoryEntry, RegistryEntry } from './toolRegistryTypes';

interface NavigationItemsProps {
  entries: readonly RegistryEntry[];
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
}

function NavigationItems({ entries, onNavigate }: NavigationItemsProps) {
  if (entries.length === 0) return null;

  return (
    <ul className="site-navigation__list" role="list">
      {entries.map((entry) => (
        <li key={entry.id}>
          <NavLink className="site-navigation__link" to={entry.path} end onClick={onNavigate}>
            {entry.title}
          </NavLink>
          {entry.kind === 'category' && <NavigationItems entries={entry.children} onNavigate={onNavigate} />}
        </li>
      ))}
    </ul>
  );
}

export function Navigation({ root }: { root: CategoryEntry }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);

  function closeMenu() {
    if (menu.current) menu.current.open = false;
    summary.current?.focus();
  }

  const onNavigate: MouseEventHandler<HTMLAnchorElement> = (event) => {
    if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      closeMenu();
    }
  };

  return (
    <details
      className="site-navigation"
      ref={menu}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && event.currentTarget.open) closeMenu();
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          event.currentTarget.open = false;
        }
      }}
    >
      <summary className="site-navigation__summary" ref={summary}>Navigation</summary>
      <nav className="site-navigation__panel" aria-label="Hauptnavigation">
        <NavLink className="site-navigation__home" to={root.path} end onClick={onNavigate}>
          {root.title}
        </NavLink>
        <NavigationItems entries={root.children} onNavigate={onNavigate} />
      </nav>
    </details>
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
