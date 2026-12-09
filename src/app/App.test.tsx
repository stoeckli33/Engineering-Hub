import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { acceptsHomePin, homePinInput, readHomeAccess, writeHomeAccess } from './homeAccess';
import { registryRoutes, toolRegistry, visibleRegistry } from './toolRegistry';
import { createSearchIndex, searchTools } from './toolSearch';

afterEach(() => vi.unstubAllGlobals());

function session() {
  const values = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => values.get(key), setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) });
}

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
    session();
    writeHomeAccess(true);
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
  it('shows public Technik and locked Home as separate dashboard cards', () => {
    const markup = renderRoute('/');
    const main = markup.split('<main')[1];
    expect(main).toMatch(/href="\/technik".*Technik.*href="\/home".*Home/);
    expect(markup).not.toContain('Pflanzen-Guide');
    expect(renderRoute('/technik').split('<main')[1]).toContain('Datenanalyse');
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

  it('protects deep links and removes private plant entries from global search until unlocked', () => {
    session();
    for (const path of ['/home', '/plant-guide', '/plant-guide/meine-vitrine', '/plant-guide/pflegekalender']) {
      const markup = renderRoute(path);
      expect(markup).toContain('type="password" inputMode="numeric"');
      expect(markup).not.toContain('data-shelf=');
      expect(markup).not.toContain('Pflanzen-Guide');
    }
    expect(searchTools(createSearchIndex(visibleRegistry(false)), 'Monstera')).toEqual([]);
    expect(homePinInput('4a13-3')).toBe('4133');
    expect(acceptsHomePin('0000')).toBe(false);
    expect(acceptsHomePin('4133')).toBe(true);
    writeHomeAccess(true);
    expect(readHomeAccess()).toBe(true);
    expect(renderRoute('/plant-guide')).toContain('Pflanzendatenbank');
    const cabinet = renderRoute('/plant-guide/meine-vitrine');
    expect(cabinet).toContain('<h1 class="page-title">Meine Pflanzenvitrine</h1>');
    expect(cabinet.match(/data-shelf="(?:top|middle|bottom)"/g)).toHaveLength(3);
    expect(searchTools(createSearchIndex(visibleRegistry(true)), 'Monstera')).not.toEqual([]);
    writeHomeAccess(false);
    expect(readHomeAccess()).toBe(false);
    expect(renderRoute('/plant-guide/meine-vitrine')).toContain('home-pin');
  });

  it('provides a way back to the overview on unknown paths', () => {
    const markup = renderRoute('/unbekannt');

    expect(markup).toContain('Seite nicht gefunden');
    expect(markup).toMatch(/href="\/"[^>]*>Zur Startseite<\/a>/);
  });
});
