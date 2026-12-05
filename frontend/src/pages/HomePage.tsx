import { useTranslation } from 'react-i18next';
import { ApiStatus } from '../components/ApiStatus';
import { PageTitle } from '../components/PageTitle';

/** Placeholder Home (step 1: paste). For now it proves the web app can reach the API. */
export function HomePage() {
  const { t } = useTranslation();
  const title = t('pages.home.title');
  return (
    <section className="max-w-doc space-y-3">
      <PageTitle title={title} />
      <h1 className="font-display text-xl font-semibold">{title}</h1>
      <p className="text-text-muted">{t('pages.home.body')}</p>
      <ApiStatus />
    </section>
  );
}
