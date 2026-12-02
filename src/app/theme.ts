export type Theme = 'light' | 'dark';

const storageKey = 'engineering-hub-theme';

export function readTheme(): Theme {
  try {
    return window.localStorage.getItem(storageKey) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function selectTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;

  try {
    window.localStorage.setItem(storageKey, theme);
  } catch {
    // The selected theme still applies when browser storage is unavailable.
  }
}
