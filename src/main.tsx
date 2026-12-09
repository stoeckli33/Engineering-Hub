import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { App } from './app/App';
import './styles/design-system.css';

const initialTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App initialTheme={initialTheme} />
    </HashRouter>
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const offlineWorker = new URL(`${import.meta.env.BASE_URL}service-worker.js`, document.baseURI);
  window.addEventListener('load', () => { void navigator.serviceWorker.register(offlineWorker).catch(() => {}); });
}
