import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageTitle } from '../components/PageTitle';

export function NotFoundPage() {
  const { t } = useTranslation();
  const title = t('pages.notFound.title');
  return (
    <section className="max-w-doc space-y-6 py-8">
      <PageTitle title={title} />
      <h1 className="font-display text-xl font-semibold">{title}</h1>
      <div className="flex flex-wrap gap-3">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 text-accent-contrast"
        >
          {t('pages.notFound.goHome')}
        </Link>
        <Link
          to="/app"
          className="inline-flex min-h-11 items-center rounded-md border border-border px-4"
        >
          {t('pages.notFound.newBrief')}
        </Link>
      </div>
    </section>
  );
}
