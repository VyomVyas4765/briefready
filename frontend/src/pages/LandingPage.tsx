import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageTitle } from '../components/PageTitle';
import { Button } from '../components/ui/Button';

/**
 * Placeholder landing page in the final type and spacing. The full page (braided-ribbon hero, feature cards,
 * diagram) is Stage 8; the design is fixed in docs/05 and the specimen.
 */
export function LandingPage() {
  const { t } = useTranslation();
  return (
    <section className="mx-auto grid min-h-[70dvh] max-w-content content-center gap-8 px-(--margin) py-16">
      <PageTitle />
      <h1 className="max-w-[12ch] font-display-tight text-hero">{t('pages.landing.title')}</h1>
      <p className="max-w-[36ch] text-lg">{t('pages.landing.body')}</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link to="/app">{t('pages.landing.cta')}</Link>
        </Button>
        <Button asChild size="lg" variant="secondary">
          <Link to="/app/examples">{t('pages.landing.example')}</Link>
        </Button>
      </div>
      <p className="text-sm text-text-muted">{t('pages.landing.fine')}</p>
    </section>
  );
}
