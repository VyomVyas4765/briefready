import type { Analysis, Question } from '@briefready/shared';
import { ChevronDown, Copy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';
import { Button } from '../ui/Button';
import { toast } from '../ui/Toaster';

/** "1. …" lines for pasting into a chat with the client. */
export function questionsAsText(
  questions: readonly Question[],
  u: (text: string) => string,
): string {
  return questions
    .map((q, i) => {
      const options = q.options.length ? `\n   ${q.options.join(' / ')}` : '';
      return `${i + 1}. ${u(q.text)}${options}`;
    })
    .join('\n');
}

export async function copyText(text: string, done: string, failed: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast(failed);
  }
}

/** The ranked questions: at most 7 shown, the rest behind "More questions (n)", plus "Copy questions". */
export function QuestionsPanel({
  analysis,
  u,
  highlight,
  className,
}: {
  analysis: Analysis;
  u: (text: string) => string;
  /** A question to flash (after tapping "Question: …" on an Unclear card). */
  highlight?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const [more, setMore] = useState(false);
  const sorted = [...analysis.questions].sort((a, b) => a.rank - b.rank);
  const visible = sorted.filter((q) => q.visible);
  const hidden = sorted.filter((q) => !q.visible);
  const clientMode = analysis.mode === 'client';

  return (
    <section
      aria-labelledby="questions-title"
      className={cx('grid gap-4 rounded-lg bg-bg p-5 shadow-card md:p-6', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="questions-title" className="font-display-tight text-xl">
          {t(clientMode ? 'review.questionsTitleClient' : 'review.questionsTitle')}
        </h2>
        {visible.length > 0 && (
          <Button
            size="sm"
            variant="secondary"
            leading={<Copy className="size-4" />}
            onClick={() =>
              copyText(questionsAsText(visible, u), t('ui.copied'), t('ui.copyFailed'))
            }
          >
            {t('review.copyQuestions')}
          </Button>
        )}
      </div>
      {visible.length === 0 ? (
        <p className="text-text-muted">{t('review.noQuestions')}</p>
      ) : (
        <ol className="grid gap-4">
          {[...visible, ...(more ? hidden : [])].map((q, i) => (
            <li
              key={q.id}
              id={`question-${q.id}`}
              tabIndex={-1}
              className={cx(
                'grid grid-cols-[1.75rem_1fr] gap-x-1 rounded-md transition-colors',
                highlight === q.id && 'animate-[pulse-ring_0.6s_ease-out_2] bg-accent-soft',
                !q.visible && 'opacity-90',
              )}
            >
              <span className="pt-px font-display text-lg text-text-muted tabular-nums">
                {i + 1}
              </span>
              <div className="grid gap-2">
                <p>{u(q.text)}</p>
                {q.options.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5" aria-label={t('review.options')}>
                    {q.options.map((option) => (
                      <li
                        key={option}
                        className="rounded-full bg-surface px-2.5 py-1 text-meta text-text-muted"
                      >
                        {option}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {hidden.length > 0 && (
        <Button
          variant="ghost"
          className="justify-self-start"
          aria-expanded={more}
          onClick={() => setMore((m) => !m)}
          trailing={
            <ChevronDown className={cx('size-4 transition-transform', more && 'rotate-180')} />
          }
        >
          {more ? t('review.fewerQuestions') : t('review.moreQuestions', { count: hidden.length })}
        </Button>
      )}
    </section>
  );
}
