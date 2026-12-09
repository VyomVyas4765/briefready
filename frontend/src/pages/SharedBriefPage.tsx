import type { BriefItem, BriefSection, SharedBrief } from '@briefready/shared';
import { Check, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import type { BadgeStatus } from '../components/brief/StatusBadge';
import { StatusBadge } from '../components/brief/StatusBadge';
import { PageTitle } from '../components/PageTitle';
import { Button } from '../components/ui/Button';
import { EmptyState, SkeletonCard } from '../components/ui/States';
import { timeUntil } from '../lib/display';
import type { FetchedShare } from '../lib/shares';
import { fetchShare } from '../lib/shares';

const TAG_STATUS: Record<NonNullable<BriefItem['tag']>, BadgeStatus> = {
  Confirmed: 'confirmed',
  Unclear: 'unclear',
  Missing: 'missing',
  'To be confirmed': 'tbc',
  Assumption: 'assumption',
};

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

/** The composed brief as a read-only document (shared links; print-friendly). */
export function BriefDocument({ doc }: { doc: SharedBrief }) {
  return (
    <>
      <header className="grid gap-3">
        <h1 className="font-display-tight text-2xl md:text-3xl">{doc.title}</h1>
        <p className="text-sm text-text-muted">{doc.statusLine}</p>
        <p className="text-sm text-text-muted">
          {[doc.preparedBy, doc.date].filter(Boolean).join(' · ')}
        </p>
      </header>
      {doc.sections.map((section) => (
        <DocSection key={section.id} section={section} />
      ))}
    </>
  );
}

function DocSection({ section }: { section: BriefSection }) {
  return (
    <section className="grid gap-3 break-inside-avoid-page">
      <h2 className="font-display-tight text-xl">{section.heading}</h2>
      {section.text &&
        (section.id === 'original' ? (
          <blockquote className="rounded-md bg-surface px-4 py-3 font-display text-quote whitespace-pre-wrap">
            {section.text}
          </blockquote>
        ) : (
          <p className="text-lg leading-relaxed whitespace-pre-wrap">{section.text}</p>
        ))}
      {section.items && section.items.length > 0 && (
        <ul
          className={section.id === 'questions' ? 'grid list-decimal gap-3 pl-6' : 'grid gap-2.5'}
        >
          {section.items.map((item) => (
            <DocItem key={item.id} item={item} numbered={section.id === 'questions'} />
          ))}
        </ul>
      )}
    </section>
  );
}

function DocItem({ item, numbered }: { item: BriefItem; numbered: boolean }) {
  const { t } = useTranslation();
  return (
    <li className={numbered ? 'pl-1' : 'grid gap-1.5 rounded-md bg-surface/60 px-4 py-3'}>
      <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1">
        {item.checked !== undefined &&
          (item.checked ? (
            <Check aria-label={t('sharedPage.done')} className="mt-1 size-4 text-confirmed" />
          ) : (
            <Square aria-hidden="true" className="mt-1 size-4 text-text-subtle" />
          ))}
        {item.tag && <StatusBadge status={TAG_STATUS[item.tag]} size="sm" />}
        <span className="min-w-0 flex-1">{item.text}</span>
      </div>
      {item.quote && <p className="font-display text-quote text-text-muted">“{item.quote}”</p>}
      {item.detail && <p className="text-sm text-text-muted">{item.detail}</p>}
      {item.options && item.options.length > 0 && (
        <p className="mt-1.5 flex flex-wrap gap-1.5">
          {item.options.map((option) => (
            <span key={option} className="rounded-full bg-surface px-2.5 py-0.5 text-sm">
              {option}
            </span>
          ))}
        </p>
      )}
    </li>
  );
}
