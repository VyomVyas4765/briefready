import type { Analysis, Span } from '@briefready/shared';
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';
import { loadedWordId } from '../../lib/flags';
import { QuoteChip } from '../brief/Bits';
import { CoachingTip, NotUseful } from './Coaching';

type Unmask = (text: string) => string;

interface AidProps {
  analysis: Analysis;
  u: Unmask;
  onLocate?: (span: Span) => void;
  onPoint?: (pointId: string) => void;
  onQuestion?: (questionId: string) => void;
}

/** A card that opens and closes (native <details>: keyboard and screen-reader support built in). */
function Disclosure({
  title,
  count,
  intro,
  open,
  children,
}: {
  title: string;
  count?: number;
  intro?: ReactNode;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group rounded-lg bg-bg shadow-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lg px-5 py-3 select-none hover:bg-surface/60 [&::-webkit-details-marker]:hidden">
        <span className="flex-1 font-medium">{title}</span>
        {count !== undefined && (
          <span className="rounded-full bg-surface px-2 text-sm text-text-muted tabular-nums">
            {count}
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          className="size-4 text-text-muted transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <div className="grid gap-3 px-5 pt-1 pb-5">
        {intro && <p className="text-sm text-text-muted">{intro}</p>}
        {children}
      </div>
    </details>
  );
}

/**
 * "How this could be read": the Expectation Gap Simulator at a glance. Each phrase the four readers split
 * on (with a link to its Unclear card, where the readings are), then the phrases they agreed on.
 */
export function GapPanel({ analysis, u, onPoint, open }: AidProps & { open?: boolean }) {
  const { t } = useTranslation();
  const hidden = new Set(analysis.hiddenFlags ?? []);
  const split = analysis.points.filter(
    (p) =>
      p.status === 'unclear' && p.ambiguity && p.ambiguity.readings.length > 1 && !hidden.has(p.id),
  );
  const agreed = analysis.aids.agreedPhrases;
  if (!split.length && !agreed.length) return null;
  return (
    <Disclosure
      title={t('aids.gapTitle')}
      intro={t('aids.gapIntro')}
      open={open}
      count={split.length + agreed.length}
    >
      {split.length > 0 && (
        <ul className="grid gap-2">
          {split.map((point) => {
            const ambiguity = point.ambiguity!;
            const counted = ambiguity.readings.some((r) => r.count > 0);
            return (
              <li key={point.id}>
                <button
                  type="button"
                  onClick={() => onPoint?.(point.id)}
                  className="flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-md bg-surface px-3.5 py-2.5 text-left hover:bg-surface-2"
                >
                  <span className="font-display text-quote">“{u(ambiguity.phrase)}”</span>
                  <span className="text-sm text-unclear">
                    {counted
                      ? t('aids.readWays', {
                          count: ambiguity.readings.length,
                          readers: ambiguity.readers || 4,
                        })
                      : t('aids.commonWays', { count: ambiguity.readings.length })}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {agreed.length > 0 && (
        <div className="grid gap-2">
          <h4 className="text-sm font-medium text-text-muted">{t('aids.agreedTitle')}</h4>
          <ul className="grid gap-2">
            {agreed.map((item) => (
              <li
                key={item.phrase}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded-md bg-confirmed-bg/60 px-3.5 py-2.5"
              >
                <span className="font-display text-quote">“{u(item.phrase)}”</span>
                <span className="text-sm text-text-muted">→ {u(item.reading)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Disclosure>
  );
}

/** Coaching on the left, "Not useful" on the right, under a flag. */
function FlagFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">{children}</div>
  );
}

const SEVERITY: Record<'low' | 'medium' | 'high', string> = {
  high: 'bg-missing-bg text-missing',
  medium: 'bg-unclear-bg text-unclear',
  low: 'bg-surface-2 text-text-muted',
};

/**
 * The review aids (docs/04 §5.3), each a section that opens: loaded words, included or not, who decides,
 * "like X" references, and risks with contradictions. Sections with nothing to show are left out.
 */
export function AidsPanel({
  analysis,
  u,
  onLocate,
  onQuestion,
  open,
}: AidProps & { open?: boolean }) {
  const { t } = useTranslation();
  // Flags marked "Not useful" stay hidden in this brief.
  const hidden = new Set(analysis.hiddenFlags ?? []);
  const shown = <T extends { id: string }>(list: readonly T[]) =>
    list.filter((f) => !hidden.has(f.id));
  const loadedWords = shown(analysis.aids.loadedWords);
  const likeRefs = shown(analysis.aids.likeRefs);
  const risks = shown(analysis.aids.risks);
  const contradictions = shown(analysis.aids.contradictions);
  const { inclusions } = analysis.aids;
  // A quote from the client's answer through a share link isn't in the original request: nothing to locate.
  const locate = (quote: { span: Span; replyId?: string }) =>
    onLocate && !quote.replyId ? () => onLocate(quote.span) : undefined;

  const decides = (['client', 'freelancer', 'both'] as const)
    .map((who) => ({
      who,
      items: [
        ...analysis.points
          .filter(
            (p) => p.whoDecides === who && (p.status === 'confirmed' || p.status === 'unclear'),
          )
          .map((p) => ({ id: p.id, label: u(p.statement), open: p.status === 'unclear' })),
        ...analysis.missing
          .filter((m) => m.whoDecides === who && m.tier === 'core')
          .map((m) => ({ id: m.id, label: m.label, open: true })),
      ],
    }))
    .filter((group) => group.items.length > 0);

  const riskCount = risks.filter((r) => r.kind !== 'contradiction').length + contradictions.length;
  const empty =
    !loadedWords.length && !inclusions.length && !likeRefs.length && !riskCount && !decides.length;

  return (
    <section aria-labelledby="aids-title" className="grid gap-3">
      <h2 id="aids-title" className="font-display-tight text-xl">
        {t('aids.title')}
      </h2>
      {empty && (
        <p className="rounded-lg bg-bg p-5 text-text-muted shadow-card">{t('aids.none')}</p>
      )}

      {riskCount > 0 && (
        <Disclosure title={t('aids.risksTitle')} count={riskCount} open={open}>
          <ul className="grid gap-3">
            {contradictions.map((c) => (
              <li key={c.id} className="grid gap-2 rounded-md bg-missing-bg/50 p-3.5">
                <p className="text-sm font-medium">{u(c.note)}</p>
                <QuoteChip text={u(c.a.text)} onLocate={locate(c.a)} className="bg-bg" />
                <QuoteChip text={u(c.b.text)} onLocate={locate(c.b)} className="bg-bg" />
                <FlagFooter>
                  <CoachingTip flag="contradiction" />
                  <NotUseful
                    flagId={c.id}
                    feedback={{ flagType: 'contradiction' }}
                    text={u(c.note)}
                  />
                </FlagFooter>
              </li>
            ))}
            {risks
              .filter((r) => r.kind !== 'contradiction')
              .map((risk) => (
                <li key={risk.id} className="grid gap-2 rounded-md bg-surface p-3.5">
                  <div className="flex items-start gap-2.5">
                    <span
                      className={cx(
                        'mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold',
                        SEVERITY[risk.severity],
                      )}
                    >
                      {t(`aids.severity.${risk.severity}`)}
                    </span>
                    <p className="text-sm font-medium">{u(risk.message)}</p>
                  </div>
                  <p className="text-sm text-text-muted">{u(risk.why)}</p>
                  {risk.quote && (
                    <QuoteChip
                      text={u(risk.quote.text)}
                      onLocate={locate(risk.quote)}
                      className="bg-bg"
                    />
                  )}
                  <FlagFooter>
                    <CoachingTip flag={risk.kind} />
                    <NotUseful
                      flagId={risk.id}
                      feedback={{ flagType: risk.kind }}
                      text={u(risk.message)}
                    />
                  </FlagFooter>
                </li>
              ))}
          </ul>
        </Disclosure>
      )}

      {loadedWords.length > 0 && (
        <Disclosure
          title={t('aids.loadedTitle')}
          count={loadedWords.length}
          intro={t('aids.loadedIntro')}
        >
          <ul className="grid gap-2">
            {loadedWords.map((hit) => (
              <li key={hit.id} className="grid gap-1 rounded-md bg-surface p-3.5">
                <button
                  type="button"
                  onClick={locate(hit)}
                  className="justify-self-start rounded-xs font-display text-quote underline decoration-unclear decoration-wavy decoration-[1.5px] underline-offset-[5px] hover:bg-surface-2"
                >
                  {u(hit.term)}
                </button>
                <p className="text-sm text-text-muted">{hit.why}</p>
                <p className="text-sm">
                  <span className="font-medium">{t('aids.ask')}</span> {hit.ask}
                </p>
                <FlagFooter>
                  <CoachingTip flag="loaded_word" />
                  <NotUseful
                    flagId={hit.id}
                    feedback={{ flagType: 'loaded_word', lexiconTermId: loadedWordId(hit.id) }}
                    text={u(hit.term)}
                  />
                </FlagFooter>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}

      {inclusions.length > 0 && (
        <Disclosure title={t('aids.inclusionsTitle')} count={inclusions.length}>
          <ul className="grid gap-2">
            {inclusions.map((item) => (
              <li key={item.itemId} className="grid gap-2 rounded-md bg-surface p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{item.label}</span>
                  <span
                    className={cx(
                      'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                      item.state === 'included' && 'bg-confirmed-bg text-confirmed',
                      item.state === 'excluded' && 'bg-surface-2 text-text-muted',
                      item.state === 'not_mentioned' && 'bg-unclear-bg text-unclear',
                    )}
                  >
                    {t(`brief.inclusion.${item.state}`)}
                  </span>
                </div>
                {item.quote && (
                  <QuoteChip
                    text={u(item.quote.text)}
                    onLocate={locate(item.quote)}
                    className="bg-bg"
                  />
                )}
              </li>
            ))}
          </ul>
        </Disclosure>
      )}

      {decides.length > 0 && (
        <Disclosure title={t('aids.decidesTitle')} intro={t('aids.decidesIntro')}>
          <div className="grid gap-4 sm:grid-cols-3">
            {decides.map((group) => (
              <div key={group.who} className="grid content-start gap-2">
                <h4 className="text-sm font-medium text-text-muted">
                  {t(`brief.who.${group.who}`)}
                </h4>
                <ul className="grid gap-1.5">
                  {group.items.map((item) => (
                    <li
                      key={item.id}
                      className={cx(
                        'rounded-md px-3 py-2 text-sm',
                        item.open ? 'bg-unclear-bg/60' : 'bg-surface',
                      )}
                    >
                      {item.label}
                      {item.open && <span className="sr-only"> ({t('aids.stillOpen')})</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Disclosure>
      )}

      {likeRefs.length > 0 && (
        <Disclosure title={t('aids.likeTitle')} count={likeRefs.length} intro={t('aids.likeIntro')}>
          <ul className="grid gap-3">
            {likeRefs.map((ref) => (
              <li key={ref.id} className="grid gap-2 rounded-md bg-surface p-3.5">
                <p className="font-medium">{u(ref.reference)}</p>
                <QuoteChip
                  text={u(ref.quote.text)}
                  onLocate={locate(ref.quote)}
                  className="bg-bg"
                />
                {ref.aspects.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm text-text-muted">{t('aids.whichPart')}</span>
                    {ref.aspects.map((aspect) => (
                      <span
                        key={aspect}
                        className="rounded-full bg-bg px-2.5 py-1 text-xs shadow-key"
                      >
                        {aspect}
                      </span>
                    ))}
                  </div>
                )}
                {ref.questionId && onQuestion && (
                  <button
                    type="button"
                    onClick={() => onQuestion(ref.questionId!)}
                    className="justify-self-start text-sm font-medium text-accent hover:underline"
                  >
                    {t('aids.seeQuestion')}
                  </button>
                )}
                <FlagFooter>
                  <CoachingTip flag="like_ref" />
                  <NotUseful
                    flagId={ref.id}
                    feedback={{ flagType: 'like_ref' }}
                    text={u(ref.reference)}
                  />
                </FlagFooter>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </section>
  );
}
