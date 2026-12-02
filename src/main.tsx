import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { App } from './app/App';
import { readTheme } from './app/theme';
import './styles/design-system.css';

const initialTheme = readTheme();
document.documentElement.dataset.theme = initialTheme;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App initialTheme={initialTheme} />
    </HashRouter>
  </StrictMode>,
);
