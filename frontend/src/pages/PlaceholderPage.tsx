import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { PageTitle } from '../components/PageTitle';

export type PlaceholderKey =
  | 'review'
  | 'brief'
  | 'briefs'
  | 'examples'
  | 'settings'
  | 'shared'
  | 'privacy'
  | 'terms'
  | 'about'
  | 'shareTarget';

/** Stand-in for a screen that a later build stage fills in. */
export function PlaceholderPage({ pageKey }: { pageKey: PlaceholderKey }) {
  const { t } = useTranslation();
  const params = useParams();
  const reference = params.id ?? params.shareId;
  const title = t(`pages.${pageKey}.title`);

  return (
    <section className="max-w-doc space-y-3">
      <PageTitle title={title} />
      <h1 className="font-display text-xl font-semibold">{title}</h1>
      <p className="text-text-muted">{t(`pages.${pageKey}.body`)}</p>
      {reference ? (
        <p className="text-sm text-text-subtle">{t('placeholder.reference', { id: reference })}</p>
      ) : null}
      <p className="text-sm text-text-subtle">{t('placeholder.inProgress')}</p>
    </section>
  );
}
