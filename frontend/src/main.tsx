import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { setLanguage } from './i18n';
import { keepApiWarm } from './lib/apiWake';
import { announceEmbedReady, isEmbedded, rememberEmbed } from './lib/embed';
import { captureInstallOffer } from './lib/install';
import { router } from './routes';
import { useSettings } from './state/settings';
import './styles/globals.css';

// The free API host sleeps when idle: start waking it now, so it's up by the time someone analyses.
keepApiWarm();
// The browser's install offer fires once, early: catch it now so Home and Settings can offer it later.
captureInstallOffer();
// The browser extension's side panel opens the app with ?embed=1.
rememberEmbed();

// After a new release, a tab (or the installed app) still running the old one asks for files that no longer
// exist, e.g. the PDF renderer, which loads on first use. Reload onto the new release instead of failing;
// once per minute at most, so a real outage can't cause a reload loop.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('briefready-reloaded-at') ?? 0);
  if (Date.now() - last < 60_000) return;
  event.preventDefault();
  sessionStorage.setItem('briefready-reloaded-at', String(Date.now()));
  window.location.reload();
});

// index.html names the landing page as canonical; every other page names itself (search engines and
// Lighthouse read it).
const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
const setCanonical = (pathname: string) => {
  if (canonical) canonical.href = new URL(pathname, canonical.href).href;
};
setCanonical(window.location.pathname);
router.subscribe((state) => setCanonical(state.location.pathname));

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root is missing from index.html');

// Hindi (Settings or the header): its strings download before the first paint, so English never flashes.
// If they can't be fetched (offline on a first visit), the app opens in English.
const language = useSettings.getState().language;
const ready = language === 'hi' ? setLanguage('hi').catch(() => undefined) : Promise.resolve();
useSettings.subscribe((state, previous) => {
  if (state.language !== previous.language) void setLanguage(state.language).catch(() => undefined);
});

// Kept minimal on purpose: motion, tooltips and toasts are set up by the shells that use them, so each page
// only downloads what it needs.
void ready.then(() => {
  createRoot(container).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
  // A link with ?tour=1 (from the README, say) opens the 90-second tour.
  if (new URLSearchParams(window.location.search).has('tour')) {
    void import('./lib/tour').then((tour) => tour.startTour());
  }
  // In the extension's side panel: once the first screen's code has loaded, the panel's own loading screen
  // gives way.
  if (isEmbedded()) {
    const stop = router.subscribe((state) => {
      if (!state.initialized) return;
      stop();
      announceEmbedReady();
    });
    if (router.state.initialized) {
      stop();
      announceEmbedReady();
    }
  }
});
