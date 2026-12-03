export type Theme = 'light' | 'dark';

export function selectTheme(theme: Theme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;

  try {
    window.localStorage.setItem(root.dataset.themeKey!, theme);
  } catch {
    // The selected theme still applies when browser storage is unavailable.
  }
}
