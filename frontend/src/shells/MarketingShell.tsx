import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { MAIN_CONTENT_ID, SkipLink } from '../components/SkipLink';

/** Landing, legal and 404 pages: simple nav and a footer. */
export function MarketingShell() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header className="border-b border-border">
        <nav
          aria-label={t('nav.primary')}
          className="mx-auto flex max-w-content items-center justify-between gap-4 px-4 py-3"
        >
          <Link to="/" className="font-display text-lg font-semibold">
            {t('app.name')}
          </Link>
          <Link
            to="/app"
            className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 text-accent-contrast"
          >
            {t('nav.tryBriefReady')}
          </Link>
        </nav>
      </header>
      <main id={MAIN_CONTENT_ID} className="mx-auto w-full max-w-content flex-1 px-4 py-10">
        <Outlet />
      </main>
      <footer className="border-t border-border">
        <nav
          aria-label={t('nav.footer')}
          className="mx-auto flex max-w-content flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-sm text-text-muted"
        >
          <span>{t('footer.credit')}</span>
          <Link to="/about">{t('nav.about')}</Link>
          <Link to="/privacy">{t('nav.privacy')}</Link>
          <Link to="/terms">{t('nav.terms')}</Link>
        </nav>
      </footer>
    </div>
  );
}
