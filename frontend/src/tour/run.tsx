import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../i18n/extra';
import { useTour } from '../lib/tour';
import { router } from '../routes';
import { BEATS, tidyUp } from './beats';
import { TourLayer } from './TourLayer';

/**
 * Starts the tour in its own layer over the app (it stays up while the tour moves between screens). Ending it
 * puts the example back as it ships, drops the simulated answers and closes what it opened.
 */
export function runTour(): void {
  if (useTour.getState().on) return;
  useTour.setState({ on: true });
  const host = document.createElement('div');
  host.id = 'tour';
  document.body.append(host);
  const root = createRoot(host);
  let ended = false;
  const end = (then?: 'start') => {
    if (ended) return;
    ended = true;
    void tidyUp().finally(() => {
      useTour.setState({ on: false });
      if (then === 'start') void router.navigate('/app');
    });
    // Unmounted after the click that ended it has finished.
    window.setTimeout(() => {
      root.unmount();
      host.remove();
    });
  };
  root.render(
    <StrictMode>
      <TourLayer beats={BEATS} onEnd={end} />
    </StrictMode>,
  );
}
