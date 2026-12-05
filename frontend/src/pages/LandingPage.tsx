import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageTitle } from '../components/PageTitle';

/** Placeholder landing page; the real one is built after the core flow. */
export function LandingPage() {
  const { t } = useTranslation();
  return (
    <section className="max-w-doc space-y-6 py-8">
      <PageTitle />
      <h1 className="font-display text-2xl font-semibold">{t('pages.landing.title')}</h1>
      <p className="text-lg text-text-muted">{t('pages.landing.body')}</p>
      <Link
        to="/app"
        className="inline-flex min-h-11 items-center rounded-md bg-accent px-5 text-accent-contrast"
      >
        {t('nav.tryBriefReady')}
      </Link>
    </section>
  );
}
