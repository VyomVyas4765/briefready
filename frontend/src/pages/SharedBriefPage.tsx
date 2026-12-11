import type { ShareAnswer } from '@briefready/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { AnswerSection } from '../components/brief/AnswerSection';
import { BriefDocument } from '../components/brief/BriefDocument';
import { PageTitle } from '../components/PageTitle';
import { Button } from '../components/ui/Button';
import { Banner, EmptyState, SkeletonCard } from '../components/ui/States';
import { timeUntil } from '../lib/display';
import type { FetchedShare } from '../lib/shares';
import { fetchShare } from '../lib/shares';
import { useSettings } from '../state/settings';
import { setLanguage } from '../i18n';
import '../i18n/extra';

/**
 * A shared brief (docs/04 §5.7): the client version of the document. Its open questions can be answered
 * right on the page, and the answers go back to the freelancer's brief. Expired or revoked links say so
 * plainly.
 */
export function SharedBriefPage() {
  const { t } = useTranslation();
  const { shareId = '' } = useParams();
  const [result, setResult] = useState<FetchedShare | null>(null);
  const [sent, setSent] = useState<ShareAnswer[]>([]);

  // The page around the brief speaks the brief's language (a Hindi copy gets Hindi buttons); leaving puts
  // back the visitor's own choice.
  const docLanguage = result?.state === 'ok' ? (result.share.snapshot.locale ?? 'en') : undefined;
  useEffect(() => {
    if (!docLanguage || docLanguage === useSettings.getState().language) return;
    void setLanguage(docLanguage).catch(() => undefined);
    return () => void setLanguage(useSettings.getState().language).catch(() => undefined);
  }, [docLanguage]);

  useEffect(() => {
    let alive = true;
    void fetchShare(shareId).then((r) => {
      if (!alive) return;
      setResult(r);
      if (r.state === 'ok') setSent(r.share.answers ?? []);
    });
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
  // Only the client version asks the client questions (a client's own "improve my request" brief doesn't).
  const open = snapshot.sections.find((section) => section.id === 'open');
  const questions =
    snapshot.audience === 'client' ? (open?.items ?? []).filter((i) => i.question) : [];
  const allSent = questions.length > 0 && sent.length >= questions.length;
  return (
    <article className="grid gap-8 rounded-xl bg-bg p-5 shadow-card sm:p-8 md:p-10 print:p-0 print:shadow-none">
      <PageTitle title={snapshot.title} />
      <p className="-mb-4 text-sm text-text-muted print:hidden">
        {t('sharedPage.expires', { when: timeUntil(expiresAt) })}
      </p>
      {questions.length > 0 && (
        <Banner
          tone={allSent ? 'success' : 'info'}
          className="print:hidden"
          title={
            allSent ? t('answer.sentTitle') : t('answer.calloutTitle', { count: questions.length })
          }
          action={
            <Button asChild size="sm" variant={allSent ? 'secondary' : 'primary'}>
              <a href="#answers">{t('answer.jump')}</a>
            </Button>
          }
        >
          {allSent ? t('answer.sentBody', { when: timeUntil(expiresAt) }) : t('answer.calloutBody')}
        </Banner>
      )}
      <BriefDocument
        doc={snapshot}
        renderSection={(section) =>
          section.id === 'open' && questions.length > 0 ? (
            <AnswerSection
              section={section}
              shareId={shareId}
              sent={sent}
              expiresAt={expiresAt}
              onSent={setSent}
            />
          ) : undefined
        }
      />
    </article>
  );
}
