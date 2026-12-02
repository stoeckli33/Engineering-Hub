import { useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router';
import { PageHeading, PageLayout } from '../components/PageLayout';
import { OverviewPage } from '../pages/OverviewPage';
import { ToolPage } from '../pages/ToolPage';
import { Breadcrumbs, Navigation } from './Navigation';
import { registryRoutes, toolRegistry } from './toolRegistry';
import type { CategoryEntry, RegistryEntry } from './toolRegistryTypes';

interface RegistryPageProps {
  entry?: RegistryEntry;
  ancestors?: readonly CategoryEntry[];
}

function RegistryPage({ entry, ancestors = [] }: RegistryPageProps) {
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
            <Navigation root={toolRegistry} />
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
    return <OverviewPage title={entry.title} description={entry.description} entries={entry.children} />;
  }

  const ToolModule = entry.module;
  return ToolModule
    ? <ToolModule key={entry.id} tool={entry} />
    : <ToolPage title={entry.title} description={entry.description} status={entry.status} />;
}

export function App() {
  return (
    <Routes>
      {registryRoutes.map(({ entry, ancestors }) => (
        <Route key={entry.id} path={entry.path} element={<RegistryPage entry={entry} ancestors={ancestors} />} />
      ))}
      <Route path="*" element={<RegistryPage />} />
    </Routes>
  );
}
