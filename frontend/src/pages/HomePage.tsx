import { useTranslation } from 'react-i18next';
import { ApiStatus } from '../components/ApiStatus';
import { PageTitle } from '../components/PageTitle';

/** Placeholder Home (step 1: paste). The real screen is Stage 5; for now it proves the web app reaches the API. */
export function HomePage() {
  const { t } = useTranslation();
  const title = t('pages.home.title');
  return (
    <section className="mx-auto grid max-w-home gap-4">
      <PageTitle title={title} />
      <h1 className="font-display-tight text-2xl md:text-2xl">{title}</h1>
      <p className="text-text-muted">{t('pages.home.body')}</p>
      <ApiStatus />
    </section>
  );
}
