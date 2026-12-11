import type { Analysis, Reply } from '@briefready/shared';
import { applyReplies, unmask } from '@briefready/shared';
import { MessageSquareReply } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';
import { relativeDate } from '../../lib/display';
import type { ClientAnswers } from '../../lib/replies';
import { applyClientReplies, undoClientChanges } from '../../lib/replies';
import { useBriefStore } from '../../state/briefStore';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { Banner } from '../ui/States';
import { toast } from '../ui/Toaster';

const UNDO_MS = 6000;

/** The client's first name when the chat named them (on this device only), else "Your client". */
export function clientName(analysis: Pick<Analysis, 'input'>, fallback: string): string {
  const sender = analysis.input.clientSender;
  const name = sender ? unmask(sender, analysis.input.maskMap).trim() : '';
  if (!name || /^\[[A-Z]+_\d+\]$/.test(name)) return fallback;
  return name.split(/\s+/)[0]!;
}

/** "Karan answered 5 of 7 questions · 2 minutes ago", while some answers aren't in the brief yet. */
export function RepliesBanner({
  analysis,
  answers,
  onReview,
  className,
}: {
  analysis: Analysis;
  answers: ClientAnswers;
  onReview: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  if (!answers.pending.length) return null;
  const name = clientName(analysis, t('replies.yourClient'));
  return (
    <div data-tour="replies" className={className}>
      <Banner
        tone="info"
        title={t('replies.banner', {
          name,
          answered: answers.answered || answers.replies.length,
          total: Math.max(answers.total, answers.answered, answers.replies.length),
          when: answers.latestAt ? relativeDate(answers.latestAt) : '',
        })}
        action={
          <Button size="sm" leading={<MessageSquareReply className="size-4" />} onClick={onReview}>
            {t('replies.review')}
          </Button>
        }
      >
        {t('replies.bannerNew', { count: answers.pending.length })}
      </Banner>
    </div>
  );
}

/**
 * Review answers: each answer with the question it answers and what it would change, applied one at a time
 * or all at once (with Undo). Skipped answers stop showing as new.
 */
export function ReviewAnswersDialog({
  analysis,
  pending,
  open,
  onOpenChange,
  u,
}: {
  analysis: Analysis;
  pending: readonly Reply[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  u: (text: string) => string;
}) {
  const { t } = useTranslation();
  const store = useBriefStore.getState();
  const previews = useMemo(
    () =>
      open
        ? pending.map((reply) => ({
            reply,
            summary: applyReplies(analysis, [reply]).changes[0]?.summary,
          }))
        : [],
    [analysis, pending, open],
  );
  const after = useMemo(
    () => (open && pending.length ? applyReplies(analysis, pending).analysis.readiness : null),
    [analysis, pending, open],
  );
  const name = clientName(analysis, '');

  const apply = (replies: readonly Reply[]) => {
    const changes = applyClientReplies(replies);
    if (!changes.length) return;
    if (replies.length >= pending.length) onOpenChange(false);
    toast(t('replies.applied', { count: changes.length }), {
      action: {
        label: t('ui.undo'),
        onClick: () => undoClientChanges(changes.map((c) => c.id)),
      },
      duration: UNDO_MS,
    });
  };
  const skip = (reply: Reply) => {
    store.skipReplies([reply.id]);
    if (pending.length <= 1) onOpenChange(false);
    toast(t('replies.skipped'));
  };
  const from = analysis.readiness.score;
  const to = after?.score ?? null;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      tall
      title={name ? t('replies.dialogTitle', { name }) : t('replies.dialogTitleAnyone')}
      description={t('replies.dialogBody')}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t('replies.notNow')}
          </Button>
          <Button onClick={() => apply(pending)} disabled={!pending.length}>
            {t('replies.applyAll', { count: pending.length })}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 pb-2">
        {from !== null && to !== null && to !== from && (
          <p className="text-sm font-medium">{t('replies.readiness', { from, to })}</p>
        )}
        <ul className="grid gap-2.5">
          {previews.map(({ reply, summary }) => (
            <li key={reply.id} className="grid gap-2 rounded-md bg-surface/60 px-4 py-3.5">
              <p className="text-sm text-text-muted">
                {t('replies.asked', { question: u(reply.question) })}
              </p>
              <p className="font-display text-quote">“{reply.text}”</p>
              {summary && (
                <p className="text-sm">
                  <span className="font-medium">{t('replies.willChange')}:</span> {u(summary)}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => apply([reply])}>
                  {t('replies.apply')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => skip(reply)}>
                  {t('replies.skip')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </ResponsiveSheet>
  );
}

/** Changes from the client's answers, newest first, each with Undo. */
export function ChangesList({ analysis, u }: { analysis: Analysis; u: (text: string) => string }) {
  const { t } = useTranslation();
  const changes = [...(analysis.changes ?? [])].reverse();
  const undo = (id: string) => {
    const before = useBriefStore.getState().analysis?.changes?.length ?? 0;
    undoClientChanges([id]);
    const left = useBriefStore.getState().analysis?.changes?.length ?? 0;
    const alsoUndone = before - left - 1;
    toast(alsoUndone > 0 ? t('replies.undoneWith', { count: alsoUndone }) : t('replies.undone'));
  };
  return (
    <div className="grid gap-3">
      <p className="text-sm text-text-muted">{t('replies.changesHint')}</p>
      <ul className="grid gap-2">
        {changes.map((change) => {
          const reply = analysis.input.replies?.find((r) => r.id === change.replyId);
          return (
            <li key={change.id} className="grid gap-1.5 rounded-md bg-surface/60 px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 font-medium">{u(change.summary)}</p>
                <Button
                  size="sm"
                  variant="secondary"
                  className="shrink-0"
                  aria-label={t('replies.undoLabel', { summary: u(change.summary) })}
                  onClick={() => undo(change.id)}
                >
                  {t('replies.undo')}
                </Button>
              </div>
              {reply && <p className="font-display text-quote text-text-muted">“{reply.text}”</p>}
              <p className="text-xs text-text-subtle">
                {relativeDate(change.at)}
                {reply ? ` · ${t('replies.asked', { question: u(reply.question) })}` : ''}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * The client's answers under their original request: the words that answer-based quotes point to. Each row
 * carries `data-reply` so a quote can be located (and flashed) here.
 */
export function ClientAnswersList({
  analysis,
  u,
  pulse,
  className,
}: {
  analysis: Pick<Analysis, 'input'>;
  u: (text: string) => string;
  /** The answer to flash (after tapping its quote). */
  pulse?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const replies = analysis.input.replies ?? [];
  if (!replies.length) return null;
  return (
    <div className={cx('grid gap-2', className)}>
      <p className="text-meta font-semibold tracking-wide text-text-muted uppercase">
        {t('replies.answersTitle')}
      </p>
      <ul className="grid gap-2">
        {replies.map((reply) => (
          <li
            key={reply.id}
            data-reply={reply.id}
            className={cx(
              'grid gap-0.5 rounded-md bg-surface px-3.5 py-2.5',
              pulse === reply.id && 'animate-[pulse-ring_0.6s_ease-out_2] bg-accent-soft',
            )}
          >
            <span className="text-xs text-text-subtle">{u(reply.question)}</span>
            <span className="font-display text-quote">“{reply.text}”</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-text-subtle">{t('replies.via')}</p>
    </div>
  );
}
