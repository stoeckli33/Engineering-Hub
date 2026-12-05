import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router';
import { IconButton } from '../components/IconButton';
import { PageHeading, PageLayout } from '../components/PageLayout';
import { OverviewPage } from '../pages/OverviewPage';
import { ToolPage } from '../pages/ToolPage';
import { Breadcrumbs, Navigation } from './Navigation';
import { selectTheme, type Theme } from './theme';
import { registryRoutes, toolRegistry } from './toolRegistry';
import type { CategoryEntry, RegistryEntry } from './toolRegistryTypes';

interface RegistryPageProps {
  entry?: RegistryEntry;
  ancestors?: readonly CategoryEntry[];
  themeToggle: ReactNode;
}

function RegistryPage({ entry, ancestors = [], themeToggle }: RegistryPageProps) {
  const { pathname } = useLocation();
  const title = entry?.title ?? 'Seite nicht gefunden';

  useEffect(() => {
    document.title = entry === toolRegistry ? title : `${title} · ${toolRegistry.title}`;
  }, [entry, title]);

  return (
    <PageLayout
      focusKey={pathname}
      header={(
        <header className="site-header">
          <div className="site-header__inner">
            <Link className="site-brand" to={toolRegistry.path}>
              <span className="site-brand__mark" aria-hidden="true">{toolRegistry.icon}</span>
              {toolRegistry.title}
            </Link>
            <div className="site-header__actions">
              {themeToggle}
              <Navigation root={toolRegistry} current={entry} ancestors={ancestors} />
            </div>
          </div>
        </header>
      )}
      navigation={entry && <Breadcrumbs ancestors={ancestors} current={entry} />}
    >
      <RegistryContent entry={entry} />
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
      : <OverviewPage key={entry.id} overviewId={entry.id} title={entry.title} description={entry.description} entries={entry.children} groups={entry.overviewGroups} />;
  }

  const ToolModule = entry.module;
  return ToolModule
    ? <ToolModule key={entry.id} tool={entry} />
    : <ToolPage title={entry.title} description={entry.description} status={entry.status} />;
}

export function App({ initialTheme = 'dark' }: { initialTheme?: Theme }) {
  const [theme, setTheme] = useState(initialTheme);
  const dark = theme === 'dark';

  function toggleTheme() {
    const next = dark ? 'light' : 'dark';
    selectTheme(next);
    setTheme(next);
  }

  const themeToggle = (
    <IconButton icon={dark ? 'sun' : 'moon'} label={dark ? 'Light Sand aktivieren' : 'Dark Anthracite aktivieren'} onClick={toggleTheme} />
  );

  return (
    <Routes>
      {registryRoutes.map(({ entry, ancestors }) => (
        <Route key={entry.id} path={entry.path} element={<RegistryPage entry={entry} ancestors={ancestors} themeToggle={themeToggle} />} />
      ))}
      {registryRoutes.flatMap(({ entry }) => entry.kind === 'tool' && entry.redirects ? entry.redirects.map(({ from, search }) => (
        <Route key={from} path={from} element={<Navigate replace to={{ pathname: entry.path, search }} />} />
      )) : [])}
      <Route path="*" element={<RegistryPage themeToggle={themeToggle} />} />
    </Routes>
  );
}
