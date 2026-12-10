import type { Analysis, EditProblem, MissingItem, Point } from '@briefready/shared';
import { ArrowRightLeft, CheckCircle2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBriefStore } from '../../state/briefStore';
import { flagTypeOf } from '../../lib/flags';
import { ImpactDots, QuoteChip, ReadingChips } from '../brief/Bits';
import { CoachingTip } from './Coaching';
import { ItemCard } from '../brief/ItemCard';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { TextArea, TextField } from '../ui/Field';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { toast } from '../ui/Toaster';

const UNDO_MS = 6000;

/** For an Unclear point, the exact words that can be read different ways (not the whole sentence around them). */
function phraseOf(
  point: Point,
): { text: string; span: { start: number; end: number } } | undefined {
  // The words in the request (a client's later "not sure" is shown as their answer, below).
  const quote = point.quotes.find((q) => !q.replyId);
  if (!quote) return undefined;
  const phrase = point.ambiguity?.phrase;
  const span = point.ambiguity?.span;
  if (
    phrase &&
    span &&
    phrase.length < quote.text.length &&
    quote.text.toLowerCase().includes(phrase.toLowerCase())
  ) {
    return { text: phrase, span };
  }
  return { text: quote.text, span: quote.span };
}

/** A Confirmed, Unclear or Assumption point, with its quotes, readings and actions. */
export function PointCard({
  point,
  analysis,
  u,
  onLocate,
  onLocateReply,
  onQuestion,
  onPickQuote,
  pulse,
  compact,
  dense,
}: {
  point: Point;
  analysis: Analysis;
  /** Unmasks text for display. */
  u: (text: string) => string;
  onLocate?: (span: { start: number; end: number }) => void;
  /** Shows one of the client's answers (sent through a share link) that a quote comes from. */
  onLocateReply?: (replyId: string) => void;
  onQuestion?: (questionId: string) => void;
  /** Edit guard's "Pick a different quote": the page asks the user to select supporting words. */
  onPickQuote?: (pointId: string, statement: string) => void;
  pulse?: boolean;
  /** The Brief's shorter version (no readings, no question link). */
  compact?: boolean;
  /** The Brief's row version: compact, on one line, the client's words as plain text. */
  dense?: boolean;
}) {
  const { t } = useTranslation();
  // Actions only: reading them this way keeps cards from re-rendering on every store change.
  const store = useBriefStore.getState();
  const [pending, setPending] = useState<{ text: string; problems: EditProblem[] } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const clientMode = analysis.mode === 'client';
  const question = analysis.questions.find((q) => q.source.refId === point.id);
  const replyOf = (replyId: string | undefined) =>
    replyId ? analysis.input.replies?.find((r) => r.id === replyId) : undefined;
  const answer = point.quotes.find((q) => q.replyId);
  const locateQuote = (quote: Point['quotes'][number]) =>
    quote.replyId
      ? onLocateReply
        ? () => onLocateReply(quote.replyId!)
        : undefined
      : onLocate
        ? () => onLocate(quote.span)
        : undefined;

  const remove = () => {
    const undo = store.deletePoint(point.id);
    toast(t('review.deleted'), {
      action: { label: t('ui.undo'), onClick: undo },
      duration: UNDO_MS,
    });
  };
  const actions =
    point.status === 'confirmed'
      ? [
          {
            label: t('review.moveToUnclear'),
            icon: <ArrowRightLeft />,
            onSelect: () => store.setPointStatus(point.id, 'unclear'),
          },
          { label: t('ui.delete'), icon: <Trash2 />, tone: 'danger' as const, onSelect: remove },
        ]
      : point.status === 'unclear'
        ? [
            {
              label: t('review.markConfirmed'),
              icon: <CheckCircle2 />,
              onSelect: () => setConfirming(true),
            },
            { label: t('ui.delete'), icon: <Trash2 />, tone: 'danger' as const, onSelect: remove },
          ]
        : [{ label: t('ui.delete'), icon: <Trash2 />, tone: 'danger' as const, onSelect: remove }];

  const commit = (text: string) => {
    const problems = store.editStatement(point.id, text);
    setPending(problems.length ? { text, problems } : null);
  };

  return (
    <>
      <ItemCard
        id={`point-${point.id}`}
        status={point.status === 'assumption' ? 'assumption' : point.status}
        clientMode={clientMode}
        statement={point.status === 'unclear' ? undefined : u(point.statement)}
        onCommit={commit}
        actions={actions}
        pulse={pulse}
        dense={dense}
        meta={
          point.status !== 'unclear' && point.status !== 'assumption' ? (
            <>
              <span>{t(`brief.who.${point.whoDecides}`)}</span>
              <span className="inline-flex items-center gap-1.5">
                {t('review.impact')} <ImpactDots value={point.impact} />
              </span>
            </>
          ) : undefined
        }
        footer={
          pending && (
            <div role="alert" className="grid gap-2.5 rounded-md bg-unclear-bg p-3.5 text-sm">
              <p className="font-medium">
                {pending.problems
                  .map((p) =>
                    p.token ? t('review.guardToken', { token: p.token }) : t('review.guardWeak'),
                  )
                  .join(' ')}
              </p>
              <p className="text-text-muted">{t('review.guardBody')}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    store.keepAsAssumption(point.id, pending.text);
                    setPending(null);
                  }}
                >
                  {t('review.keepAssumption')}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setPending(null)}>
                  {t('ui.undo')}
                </Button>
                {onPickQuote && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      onPickQuote(point.id, pending.text);
                      setPending(null);
                    }}
                  >
                    {t('review.pickQuote')}
                  </Button>
                )}
              </div>
            </div>
          )
        }
      >
        {point.status === 'unclear' && dense && (
          <>
            {phraseOf(point) && (
              <p className="font-display text-quote leading-snug">“{u(phraseOf(point)!.text)}”</p>
            )}
            <p className="text-sm text-text-muted">{u(point.statement)}</p>
          </>
        )}
        {point.status === 'unclear' && answer && (
          <p className="text-sm">
            <span className="font-medium">{t('replies.answerLabel')}:</span>{' '}
            <span className="font-display text-quote">“{u(answer.text)}”</span>
          </p>
        )}
        {point.status === 'unclear' && !dense && (
          <>
            {phraseOf(point) && (
              <QuoteChip
                text={u(phraseOf(point)!.text)}
                onLocate={onLocate ? () => onLocate(phraseOf(point)!.span) : undefined}
              />
            )}
            <p className="-mt-1 text-control text-text-muted">{u(point.statement)}</p>
            {!compact && point.ambiguity && point.ambiguity.readings.length > 1 && (
              <ReadingChips
                readings={point.ambiguity.readings}
                readers={point.ambiguity.readers || 4}
              />
            )}
            {!compact && question && onQuestion && (
              <button
                type="button"
                onClick={() => onQuestion(question.id)}
                className="text-left text-sm font-medium text-accent hover:underline"
              >
                {t('review.questionLink', { text: u(question.text) })}
              </button>
            )}
            {!compact && <CoachingTip flag={flagTypeOf(point, analysis)} />}
          </>
        )}
        {point.status === 'confirmed' &&
          dense &&
          point.quotes.slice(0, 1).map((quote) => (
            <p key="quote" className="text-quote text-text-muted">
              {quote.replyId && (
                <span className="font-ui text-sm font-medium text-text">
                  {t('replies.answerLabel')}:{' '}
                </span>
              )}
              <span className="font-display">“{u(quote.text)}”</span>
            </p>
          ))}
        {point.status === 'confirmed' &&
          !dense &&
          point.quotes.map((quote, index) => {
            const reply = replyOf(quote.replyId);
            return (
              <QuoteChip
                key={index}
                text={u(quote.text)}
                {...(reply ? { context: u(reply.question) } : {})}
                onLocate={locateQuote(quote)}
              />
            );
          })}
        {point.status === 'assumption' && (
          <p className="-mt-1 text-sm text-text-muted">
            {t('review.assumptionNote')}
            {point.note ? ` · “${point.note}”` : ''}
          </p>
        )}
      </ItemCard>
      <Dialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('review.confirmTitle')}
        description={t('review.confirmBody')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {t('ui.cancel')}
            </Button>
            <Button
              onClick={() => {
                store.setPointStatus(point.id, 'confirmed');
                setConfirming(false);
              }}
            >
              {t('review.markConfirmed')}
            </Button>
          </>
        }
      />
    </>
  );
}

/** A decision the request doesn't settle: why it matters, who decides, and "Add answer" / "Not needed". */
export function MissingCard({
  item,
  analysis,
  u,
}: {
  item: MissingItem;
  analysis: Analysis;
  u: (text: string) => string;
}) {
  const { t } = useTranslation();
  // Actions only: reading them this way keeps cards from re-rendering on every store change.
  const store = useBriefStore.getState();
  const [answering, setAnswering] = useState(false);
  const [answer, setAnswer] = useState('');
  const [note, setNote] = useState('');
  const answered = analysis.points.filter(
    (p) => p.status === 'assumption' && p.slotId === item.slotId,
  );

  const dismiss = () => {
    const undo = store.dismissSlot(item.slotId);
    toast(t('review.dismissed', { label: item.label }), {
      action: { label: t('ui.undo'), onClick: undo },
      duration: UNDO_MS,
    });
  };

  return (
    <>
      <ItemCard
        id={`missing-${item.slotId}`}
        status="missing"
        clientMode={analysis.mode === 'client'}
        statement={item.label}
        meta={<span>{t(`brief.who.${item.whoDecides}`)}</span>}
        footer={
          answered.length > 0 ? (
            <p className="rounded-md bg-assumption-bg px-3.5 py-2.5 text-sm">
              {t('review.youAdded', { text: answered.map((p) => u(p.statement)).join(' · ') })}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => setAnswering(true)}>
                {t('review.addAnswer')}
              </Button>
              <Button size="sm" variant="ghost" onClick={dismiss}>
                {t('review.notNeeded')}
              </Button>
            </div>
          )
        }
      >
        <p className="-mt-1 text-control text-text-muted">
          {item.why} {t('review.notMentionedYet')}
        </p>
      </ItemCard>
      <ResponsiveSheet
        open={answering}
        onOpenChange={setAnswering}
        title={t('review.answerTitle', { label: item.label })}
        description={t('review.answerHint')}
        footer={
          <Button
            className="w-full sm:w-auto"
            disabled={!answer.trim()}
            onClick={() => {
              store.addAnswer(item, answer.trim(), note.trim() || undefined);
              setAnswering(false);
              setAnswer('');
              setNote('');
            }}
          >
            {t('review.saveAnswer')}
          </Button>
        }
      >
        <div className="grid gap-4 pb-2">
          <TextArea
            label={t('review.answerLabel')}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            minRows={2}
            maxRows={6}
          />
          <TextField
            label={t('review.noteLabel')}
            placeholder={t('review.notePlaceholder')}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </ResponsiveSheet>
    </>
  );
}
