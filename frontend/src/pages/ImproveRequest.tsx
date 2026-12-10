import type { Analysis, Question } from '@briefready/shared';
import { composeImprovedRequest, prepareTextInput } from '@briefready/shared';
import { Copy, RotateCcw } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ReadinessGauge } from '../components/brief/ReadinessGauge';
import { PageTitle } from '../components/PageTitle';
import { copyText } from '../components/review/QuestionsPanel';
import { Button } from '../components/ui/Button';
import { cx } from '../lib/cx';
import { unmasker } from '../lib/display';
import { useBriefStore } from '../state/briefStore';
import '../i18n/extra';

/**
 * Client mode, step 3 (docs/04 §5.4): answer the questions a freelancer would ask, see the improved request
 * update as you go, copy it, or check it again. The additions are only the client's own answers.
 */
export function ImproveRequest({ analysis }: { analysis: Analysis }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const u = unmasker(analysis);
  const questions = analysis.questions
    .filter((q) => q.visible)
    .sort((a, b) => a.rank - b.rank)
    .map((q) => ({ ...q, text: u(q.text) }));
  const original = analysis.input.raw ?? u(analysis.input.masked);
  const improved = composeImprovedRequest(original, questions);
  const answered = questions.filter((q) => q.answer?.trim()).length;

  const checkAgain = () => {
    const id = useBriefStore
      .getState()
      .analyse({ input: prepareTextInput(improved), mode: 'client' });
    navigate(`/app/review/${id}`);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,var(--container-doc))_var(--container-rail)] lg:justify-center">
      <PageTitle title={t('improve.title')} />
      <article className="grid min-w-0 content-start gap-8 rounded-xl bg-bg p-5 shadow-card sm:p-8 md:p-10">
        <header className="grid gap-3">
          <h1 className="font-display-tight text-2xl md:text-3xl">{t('improve.title')}</h1>
          <p className="text-text-muted">{t('improve.intro')}</p>
        </header>
        {questions.length === 0 ? (
          <p className="rounded-lg bg-surface p-5 text-text-muted">{t('improve.nothing')}</p>
        ) : (
          <ol className="grid gap-6">
            {questions.map((question, index) => (
              <AnswerRow key={question.id} question={question} number={index + 1} />
            ))}
          </ol>
        )}
      </article>

      <aside className="grid content-start gap-4 lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-lg bg-bg p-5 shadow-card">
          <ReadinessGauge readiness={analysis.readiness} />
        </div>
        <section
          aria-labelledby="improved-title"
          className="grid gap-3 rounded-lg bg-bg p-5 shadow-card"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="improved-title" className="font-medium">
              {t('improve.previewTitle')}
            </h2>
            <span className="text-sm text-text-muted">
              {t('improve.answered', { count: answered, total: questions.length })}
            </span>
          </div>
          <pre
            aria-live="polite"
            className="max-h-[50dvh] overflow-y-auto rounded-md bg-surface p-4 font-display text-quote whitespace-pre-wrap"
          >
            {improved}
          </pre>
          <div className="flex flex-wrap gap-2">
            <Button
              leading={<Copy className="size-4" />}
              onClick={() => copyText(improved, t('ui.copied'), t('ui.copyFailed'))}
            >
              {t('improve.copy')}
            </Button>
            <Button
              variant="secondary"
              leading={<RotateCcw className="size-4" />}
              disabled={!answered}
              onClick={checkAgain}
            >
              {t('improve.checkAgain')}
            </Button>
          </div>
        </section>
      </aside>
    </div>
  );
}

/** One question: its options as chips (tap to choose, tap again to clear), plus "Other…" for own words. */
function AnswerRow({ question, number }: { question: Question; number: number }) {
  const { t } = useTranslation();
  const answer = question.answer ?? '';
  const isOption = question.options.includes(answer);
  const [other, setOther] = useState(Boolean(answer) && !isOption);
  const otherField = useRef<HTMLInputElement>(null);
  const set = (value: string) => useBriefStore.getState().answerQuestion(question.id, value);
  return (
    <li className="grid gap-3">
      <p className="flex gap-3 text-statement font-medium">
        <span className="font-display text-text-subtle tabular-nums">{number}</span>
        <span>{question.text}</span>
      </p>
      <div role="group" aria-label={question.text} className="flex flex-wrap gap-2 pl-7">
        {question.options.map((option) => {
          const chosen = answer === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={chosen}
              onClick={() => {
                setOther(false);
                set(chosen ? '' : option);
              }}
              className={cx(
                'min-h-10 rounded-full px-3.5 text-sm transition-colors',
                chosen
                  ? 'bg-accent text-accent-contrast'
                  : 'bg-surface text-text hover:bg-surface-2',
              )}
            >
              {option}
            </button>
          );
        })}
        {question.allowOther && (
          <button
            type="button"
            aria-pressed={other}
            onClick={() => {
              setOther(!other);
              if (other || isOption) set('');
              // Opening "Other…" is a request to type: move there once the field exists.
              if (!other) requestAnimationFrame(() => otherField.current?.focus());
            }}
            className={cx(
              'min-h-10 rounded-full px-3.5 text-sm transition-colors',
              other ? 'bg-accent-soft text-accent' : 'bg-surface text-text hover:bg-surface-2',
            )}
          >
            {t('improve.other')}
          </button>
        )}
      </div>
      {other && (
        <input
          ref={otherField}
          aria-label={t('improve.otherLabel', { question: question.text })}
          defaultValue={isOption ? '' : answer}
          onChange={(e) => set(e.target.value)}
          placeholder={t('improve.otherPlaceholder')}
          className="ml-7 min-h-11 rounded-md bg-surface px-4 shadow-focus-off focus:bg-bg focus:shadow-focus focus:outline-none"
        />
      )}
    </li>
  );
}
