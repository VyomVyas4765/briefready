import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { MAIN_CONTENT_ID } from '../components/SkipLink';

/** The public, read-only shared brief: no app shell, never indexed by search engines. */
export function DocumentShell() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col">
      <meta name="robots" content="noindex" />
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-doc items-center justify-between gap-4 px-4 py-3 text-sm">
          <span className="text-text-muted">{t('shared.header')}</span>
          <Link to="/" className="inline-flex min-h-11 items-center font-semibold">
            {t('shared.makeYourOwn')}
          </Link>
        </div>
      </header>
      <main id={MAIN_CONTENT_ID} className="mx-auto w-full max-w-doc flex-1 px-4 py-10">
        <Outlet />
      </main>
    </div>
  );
}
