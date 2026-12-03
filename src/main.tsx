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
