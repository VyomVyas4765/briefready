import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import './i18n';
import { keepApiWarm } from './lib/apiWake';
import { captureInstallOffer } from './lib/install';
import { router } from './routes';
import './styles/globals.css';

// The free API host sleeps when idle: start waking it now, so it's up by the time someone analyses.
keepApiWarm();
// The browser's install offer fires once, early: catch it now so Home and Settings can offer it later.
captureInstallOffer();

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root is missing from index.html');

// Kept minimal on purpose: motion, tooltips and toasts are set up by the shells that use them, so each page
// only downloads what it needs.
createRoot(container).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
