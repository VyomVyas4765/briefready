import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { BriefDocument } from '../components/brief/BriefDocument';
import { PageTitle } from '../components/PageTitle';
import { Button } from '../components/ui/Button';
import { EmptyState, SkeletonCard } from '../components/ui/States';
import { timeUntil } from '../lib/display';
import type { FetchedShare } from '../lib/shares';
import { fetchShare } from '../lib/shares';

/**
 * A shared brief (docs/04 §5.7): the composed document, read-only, with no inputs of any kind. Expired or
 * revoked links say so plainly.
 */
export function SharedBriefPage() {
  const { t } = useTranslation();
  const { shareId = '' } = useParams();
  const [result, setResult] = useState<FetchedShare | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchShare(shareId).then((r) => alive && setResult(r));
    return () => {
      alive = false;
    };
  }, [shareId]);

  if (!result) {
    return (
      <div className="grid gap-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }
  if (result.state !== 'ok') {
    const key = result.state === 'error' ? 'error' : 'expired';
    return (
      <>
        <PageTitle title={t(`sharedPage.${key}Title`)} />
        <EmptyState
          level={1}
          title={t(`sharedPage.${key}Title`)}
          actions={
            <Button asChild>
              <Link to="/">{t('shared.makeYourOwn')}</Link>
            </Button>
          }
        >
          {t(`sharedPage.${key}Body`)}
        </EmptyState>
      </>
    );
  }
  const { snapshot, expiresAt } = result.share;
  return (
    <article className="grid gap-8 rounded-xl bg-bg p-5 shadow-card sm:p-8 md:p-10 print:p-0 print:shadow-none">
      <PageTitle title={snapshot.title} />
      <p className="-mb-4 text-sm text-text-muted print:hidden">
        {t('sharedPage.expires', { when: timeUntil(expiresAt) })}
      </p>
      <BriefDocument doc={snapshot} />
    </article>
  );
}
