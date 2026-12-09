import { useEffect, useRef } from 'react';
import { PageTitle } from '../components/PageTitle';
import { useSettings } from '../state/settings';
import { Features } from './landing/Features';
import './landing/landing.css';
import { More } from './landing/More';
import { startLanding } from './landing/motion';
import { Proof } from './landing/Proof';
import { Story } from './landing/Story';

/**
 * The landing page (docs/04 §5.1 and docs/05): the pinned story with the braided ribbons, "There's a check for
 * that.", the four readers, the honesty diagram, privacy, FAQ and the final call to action. The markup is
 * static; ./landing/motion.ts brings it to life and cleans up when the page is left.
 */
export function LandingPage() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!root.current) return;
    const reduced =
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      useSettings.getState().motion === 'reduced';
    return startLanding(root.current, reduced);
  }, []);
  // Starts with "js" so entrances are hidden from the first paint (no flash before they rise in).
  return (
    <div ref={root} className="landing js">
      <PageTitle />
      <Story />
      <Features />
      <Proof />
      <More />
    </div>
  );
}
