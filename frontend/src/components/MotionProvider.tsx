import { LazyMotion, MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';
import { loadMotionFeatures } from '../lib/motion';
import { useSettings } from '../state/settings';

/**
 * Motion for one animated component (sheet, tabs, item card, quill). Each wraps itself, so the animation
 * library arrives with the screens that animate, not with the app's first page. Follows the device's
 * reduced-motion setting, and Settings → Motion → Reduced.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  const motion = useSettings((s) => s.motion);
  return (
    <LazyMotion features={loadMotionFeatures}>
      <MotionConfig reducedMotion={motion === 'reduced' ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
