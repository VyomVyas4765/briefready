import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

/** A keyboard key, drawn as a small keycap. `tone="onAccent"` for use inside a primary button. */
export function Kbd({
  children,
  tone = 'default',
  className,
}: {
  children: ReactNode;
  tone?: 'default' | 'onAccent';
  className?: string;
}) {
  return (
    <kbd
      className={cx(
        'inline-flex min-w-6 items-center justify-center rounded-xs px-1.5 py-0.5 font-ui text-xs leading-none font-medium',
        tone === 'onAccent'
          ? 'bg-white/18 text-accent-contrast'
          : 'bg-bg text-text-muted shadow-kbd',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/** "Ctrl" on Windows and Linux, "⌘" on Apple devices. */
export function modKey(): string {
  if (typeof navigator === 'undefined') return 'Ctrl';
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl';
}
