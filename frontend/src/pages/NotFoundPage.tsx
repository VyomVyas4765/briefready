import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageTitle } from '../components/PageTitle';
import { Button } from '../components/ui/Button';

export function NotFoundPage() {
  const { t } = useTranslation();
  const title = t('pages.notFound.title');
  return (
    <section className="mx-auto grid min-h-[60dvh] max-w-content content-center justify-items-start gap-6 px-(--margin) py-16">
      <PageTitle title={title} />
      <p className="font-hand text-hand text-accent">404</p>
      <h1 className="font-display-tight text-3xl">{title}</h1>
      <p className="text-lg text-text-muted">{t('pages.notFound.body')}</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/">{t('pages.notFound.goHome')}</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link to="/app">{t('pages.notFound.newBrief')}</Link>
        </Button>
      </div>
    </section>
  );
}
