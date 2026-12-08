import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { PageTitle } from '../components/PageTitle';
import { EmptyState } from '../components/ui/States';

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
    <div>
      <PageTitle title={title} />
      <EmptyState
        level={1}
        title={title}
        art={<span className="font-hand text-hand">{t('placeholder.inProgress')}</span>}
      >
        <p>{t(`pages.${pageKey}.body`)}</p>
        {reference && (
          <p className="mt-2 text-sm text-text-subtle">
            {t('placeholder.reference', { id: reference })}
          </p>
        )}
      </EmptyState>
    </div>
  );
}
