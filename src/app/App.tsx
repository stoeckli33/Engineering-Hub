import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router';
import { IconButton } from '../components/IconButton';
import { PageHeading, PageLayout } from '../components/PageLayout';
import { OverviewPage } from '../pages/OverviewPage';
import { ToolPage } from '../pages/ToolPage';
import { Breadcrumbs, Navigation } from './Navigation';
import { HomeGate } from './HomeGate';
import { readHomeAccess, writeHomeAccess } from './homeAccess';
import { selectTheme, type Theme } from './theme';
import { registryRoutes, toolRegistry, visibleRegistry } from './toolRegistry';
import type { CategoryEntry, RegistryEntry } from './toolRegistryTypes';

interface RegistryPageProps {
  entry?: RegistryEntry;
  ancestors?: readonly CategoryEntry[];
  themeToggle: ReactNode;
  root: CategoryEntry;
  locked?: boolean;
  changeHome: (unlocked: boolean) => void;
}

function RegistryPage({ entry, ancestors = [], themeToggle, root, locked, changeHome }: RegistryPageProps) {
  const { pathname } = useLocation();
  const title = locked ? 'Home' : entry?.title ?? 'Seite nicht gefunden';
  const inHome = entry?.id === 'home' || ancestors.some(({ id }) => id === 'home');

  useEffect(() => {
    document.title = entry === toolRegistry ? title : `${title} · ${toolRegistry.title}`;
  }, [entry, title]);

  return (
    <PageLayout
      focusKey={`${pathname}:${Boolean(locked)}`}
      header={(
        <header className="site-header" data-home-unlocked={inHome && !locked || undefined}>
          <div className="site-header__inner">
            <Link className="site-brand" to={toolRegistry.path}>
              <span className="site-brand__mark" aria-hidden="true">{toolRegistry.icon}</span>
              {toolRegistry.title}
            </Link>
            <div className="site-header__actions">
              {!locked && inHome && <IconButton icon="lock" label="Home sperren" onClick={() => changeHome(false)} />}
              {themeToggle}
              <Navigation root={root} current={locked ? undefined : entry} ancestors={locked ? [] : ancestors} />
            </div>
          </div>
        </header>
      )}
      navigation={entry && !locked && <Breadcrumbs ancestors={ancestors} current={entry} />}
    >
      {locked ? <HomeGate unlock={() => changeHome(true)} /> : <RegistryContent entry={entry?.id === root.id ? root : entry} />}
    </PageLayout>
  );
}

function RegistryContent({ entry }: Pick<RegistryPageProps, 'entry'>) {
  if (!entry) {
    return (
      <>
        <PageHeading title="Seite nicht gefunden" description="Diese Adresse ist im Engineering-Hub nicht vorhanden." />
        <Link to={toolRegistry.path}>Zur Startseite</Link>
      </>
    );
  }

  if (entry.kind === 'category') {
    const child = entry.children.find(({ id }) => id === entry.defaultChildId);
    return child ? <RegistryContent entry={child} />
      : <OverviewPage key={entry.id} overviewId={entry.id === 'tech' ? 'dashboard' : entry.id === 'dashboard' ? 'dashboard-sections' : entry.id}
        title={entry.title} description={entry.description} entries={entry.children} groups={entry.overviewGroups} />;
  }

  const ToolModule = entry.module;
  return ToolModule
    ? <ToolModule key={entry.id} tool={entry} />
    : <ToolPage title={entry.title} description={entry.description} status={entry.status} />;
}

export function App({ initialTheme = 'dark' }: { initialTheme?: Theme }) {
  const [theme, setTheme] = useState(initialTheme);
  const [homeUnlocked, setHomeUnlocked] = useState(readHomeAccess);
  const root = useMemo(() => visibleRegistry(homeUnlocked), [homeUnlocked]);
  const dark = theme === 'dark';

  function toggleTheme() {
    const next = dark ? 'light' : 'dark';
    selectTheme(next);
    setTheme(next);
  }

  function changeHome(unlocked: boolean) {
    writeHomeAccess(unlocked);
    setHomeUnlocked(unlocked);
  }

  const themeToggle = (
    <IconButton icon={dark ? 'sun' : 'moon'} label={dark ? 'Light Sand aktivieren' : 'Dark Anthracite aktivieren'} onClick={toggleTheme} />
  );

  return (
    <Routes>
      {registryRoutes.map(({ entry, ancestors }) => (
        <Route key={entry.id} path={entry.path} element={<RegistryPage entry={entry} ancestors={ancestors} themeToggle={themeToggle} root={root}
          locked={!homeUnlocked && (entry.id === 'home' || ancestors.some(({ id }) => id === 'home'))} changeHome={changeHome} />} />
      ))}
      {registryRoutes.flatMap(({ entry }) => entry.kind === 'tool' && entry.redirects ? entry.redirects.map(({ from, search }) => (
        <Route key={from} path={from} element={<Navigate replace to={{ pathname: entry.path, search }} />} />
      )) : [])}
      {registryRoutes.filter(({ entry }) => entry.path.startsWith('/plant-guide')).map(({ entry }) => (
        <Route key={`home-${entry.id}`} path={`/home${entry.path}`} element={<Navigate replace to={entry.path} />} />
      ))}
      <Route path="*" element={<RegistryPage themeToggle={themeToggle} root={root} changeHome={changeHome} />} />
    </Routes>
  );
}
