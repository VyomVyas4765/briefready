import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { BrandMark } from '../components/Brand';
import { MAIN_CONTENT_ID } from '../components/SkipLink';
import { Button } from '../components/ui/Button';
import '../i18n/extra';

/** The public, read-only shared brief: a slim header strip, the document, no app chrome. Never indexed. */
export function DocumentShell() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col bg-surface print:bg-bg">
      <meta name="robots" content="noindex" />
      <header className="border-b border-border bg-bg print:hidden">
        <div className="mx-auto flex max-w-doc items-center justify-between gap-4 px-(--margin) py-2.5 text-sm">
          <span className="inline-flex items-center gap-2.5 text-text-muted">
            <BrandMark className="size-6 rounded-xs" />
            {t('shared.header')}
          </span>
          <Button asChild size="sm" variant="secondary">
            <Link to="/">{t('shared.makeYourOwn')}</Link>
          </Button>
        </div>
      </header>
      <main id={MAIN_CONTENT_ID} className="mx-auto w-full max-w-doc flex-1 px-(--margin) py-10">
        <Outlet />
      </main>
    </div>
  );
}
