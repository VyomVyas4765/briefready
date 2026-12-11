import type { ReactNode } from 'react';
import { cx } from '../lib/cx';
import { useScrolled } from '../lib/useScrolled';

/**
 * The light-glass nav bar (docs/05): part of the page at the top, a white see-through bar with a hairline
 * edge once content scrolls under it. Its contents line up with the page's left and right edges.
 */
export function NavBar({
  left,
  center,
  right,
  label,
}: {
  left: ReactNode;
  center?: ReactNode;
  right: ReactNode;
  label: string;
}) {
  const scrolled = useScrolled();
  return (
    <header className="sticky top-2 z-40 mt-2 px-3 md:top-3 md:mt-3 md:px-0">
      <nav
        aria-label={label}
        className={cx(
          'mx-auto grid h-14 grid-cols-[1fr_auto] items-center gap-4 rounded-lg border pr-1.5 pl-[calc(var(--margin)-13px)] transition-[background-color,box-shadow,border-color] duration-300 ease-out md:h-[60px] md:w-[calc(100vw-2*var(--edge)+32px)] md:grid-cols-[1fr_auto_1fr] md:px-[15px]',
          scrolled ? 'glass border-text/8' : 'border-transparent bg-transparent',
        )}
      >
        <div className="justify-self-start">{left}</div>
        {center !== undefined && (
          <div className="hidden justify-self-center md:block">{center}</div>
        )}
        <div className="flex items-center gap-1.5 justify-self-end">{right}</div>
      </nav>
    </header>
  );
}

/** A quiet nav link: muted text, a soft pill on hover, ink when it's the current page. */
export const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'inline-flex min-h-11 items-center rounded-md px-3.5 text-control font-medium whitespace-nowrap transition-colors duration-150',
    isActive ? 'text-text' : 'text-text-muted hover:bg-text/5 hover:text-text',
  );
