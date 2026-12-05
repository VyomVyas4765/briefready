import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet } from 'react-router';
import { MAIN_CONTENT_ID, SkipLink } from '../components/SkipLink';

const NAV_ITEMS = [
  { to: '/app', labelKey: 'nav.newBrief', end: true },
  { to: '/app/briefs', labelKey: 'nav.myBriefs', end: false },
  { to: '/app/examples', labelKey: 'nav.examples', end: false },
  { to: '/app/settings', labelKey: 'nav.settings', end: false },
] as const;

/**
 * The app's frame. Placeholder layout until the design system lands: the phone bottom tab bar and the
 * step indicator come with it.
 */
export function AppShell() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-content flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
          <Link to="/" className="font-display text-lg font-semibold">
            {t('app.name')}
          </Link>
          <nav aria-label={t('nav.primary')}>
            <ul className="flex flex-wrap gap-x-1">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className="inline-flex min-h-11 items-center rounded-md px-3 text-text-muted aria-[current=page]:bg-surface aria-[current=page]:text-text"
                  >
                    {t(item.labelKey)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id={MAIN_CONTENT_ID} className="mx-auto w-full max-w-content flex-1 px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
