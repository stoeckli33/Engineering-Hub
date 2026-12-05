import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { registryRoutes, toolRegistry } from './toolRegistry';

function renderRoute(path: string) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('tool registry', () => {
  it('uses unique IDs and paths and identifies the parent category of every child', () => {
    expect(new Set(registryRoutes.map(({ entry }) => entry.id)).size).toBe(registryRoutes.length);
    const paths = registryRoutes.map(({ entry }) => entry.path.toLowerCase().replace(/\/+$/, ''));
    expect(new Set(paths).size).toBe(registryRoutes.length);

    for (const { entry, ancestors } of registryRoutes) {
      const parent = ancestors.at(-1);
      expect(entry.category).toBe(parent?.id);
      if (entry.kind === 'category' && entry.defaultChildId) {
        expect(entry.children.some((child) => child.id === entry.defaultChildId)).toBe(true);
      }
    }
  });

  it('opens every registered address and marks it as current in the navigation', () => {
    for (const { entry } of registryRoutes) {
      const markup = renderRoute(entry.path);
      const navClass = entry === toolRegistry ? 'site-navigation__home' : 'site-navigation__link';
      const isOverview = entry.kind === 'category' && entry !== toolRegistry && entry.children.length > 0 && !entry.defaultChildId;
      const titleMarkup = renderToStaticMarkup(<>{isOverview ? `Übersicht ${entry.title}` : entry.title}</>);
      const activeLink = markup.match(new RegExp(`<a aria-current="page" class="${navClass} active"[^>]*>[^<]*</a>`));

      expect(markup).not.toContain('<h1 class="page-title">Seite nicht gefunden</h1>');
      expect(activeLink?.[0]).toContain(`>${titleMarkup}</a>`);
    }
  });
});

describe('application routes', () => {
  it('groups the dashboard from the registry and keeps the reset in its heading', () => {
    const markup = renderRoute('/');
    expect(markup).toMatch(/page-heading-action[^>]*>.*Standardreihenfolge wiederherstellen/);
    expect(markup).toMatch(/dashboard-heading">Technik<.*Datenanalyse<.*dashboard-home-heading">Home<.*Pflanzen-Guide</);
  });
  it('shows a nested overview and links to the registered tools', () => {
    const markup = renderRoute('/pumpentechnik/pumpenauswahl');

    expect(markup).toContain('aria-label="Navigationspfad"');
    expect(markup).toContain('aria-current="page">Pumpenauswahl</li>');
    expect(markup).toMatch(/class="overview-card is-tool"[^>]*href="\/pumpentechnik\/pumpenauswahl\/pumpenauslegung"/);
  });

  it('opens an application module at its deep link', () => {
    const markup = renderRoute('/pumpentechnik/pumpenauswahl/pumpenauslegung');

    expect(markup).toContain('aria-current="page">Pumpenauslegung</li>');
    expect(markup).toContain('Geplant');
    expect(markup).toContain('Eingaben für Förderstrom und Förderhöhe');
  });

  it('opens the three cabinet shelves from the plant guide and the direct route', () => {
    for (const path of ['/plant-guide', '/plant-guide/meine-vitrine']) {
      const markup = renderRoute(path);
      expect(markup).toContain('<h1 class="page-title">Meine Vitrine</h1>');
      expect(markup.match(/data-shelf="(?:top|middle|bottom)"/g)).toHaveLength(3);
      expect(markup).toContain('href="/plant-guide/pflanzenbeleuchtung"');
    }
  });

  it('provides a way back to the overview on unknown paths', () => {
    const markup = renderRoute('/unbekannt');

    expect(markup).toContain('Seite nicht gefunden');
    expect(markup).toMatch(/href="\/"[^>]*>Zur Startseite<\/a>/);
  });
});
