import type { BriefItem, BriefSection, ShareAnswer, ShareAnswerInput } from '@briefready/shared';
import { SHARE_ANSWER_LIMITS } from '@briefready/shared';
import { Paperclip, Send } from 'lucide-react';
import type { ReactNode } from 'react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';
import { timeUntil } from '../../lib/display';
import type { SendFailure } from '../../lib/shares';
import { sendAnswers } from '../../lib/shares';
import { Button } from '../ui/Button';
import { TextArea, TextField } from '../ui/Field';
import { Banner } from '../ui/States';
import { SectionHeading } from './BriefLayout';

interface Draft {
  /** The option picked. */
  choice?: number;
  /** "In my own words" is picked. */
  own?: boolean;
  /** Their own words, or detail for an option like "A different date". */
  text: string;
}

/** Options that need a word more ("A different date"): picking one also offers a text box. */
const NEEDS_DETAIL = /^(?:a different|another|other|something else)\b|^कोई और/i;
const MAX = SHARE_ANSWER_LIMITS.chars;

const isQuestion = (item: BriefItem) => Boolean(item.question);

/** A sent answer shown again as the client left it. */
function draftOf(item: BriefItem, answer: ShareAnswer): Draft {
  if (answer.choice !== undefined && item.options?.[answer.choice] === answer.text) {
    return { choice: answer.choice, text: '' };
  }
  return { own: true, text: answer.text };
}

/** What a draft sends: the option as shown, or the client's own words. */
function inputOf(item: BriefItem, draft: Draft | undefined): ShareAnswerInput | undefined {
  if (!draft) return undefined;
  const words = draft.text.trim();
  const options = item.options ?? [];
  if (draft.choice !== undefined && !draft.own && options[draft.choice] !== undefined) {
    if (NEEDS_DETAIL.test(options[draft.choice]!) && words) {
      return { questionId: item.id, text: words };
    }
    return { questionId: item.id, text: options[draft.choice]!, choice: draft.choice };
  }
  return words ? { questionId: item.id, text: words } : undefined;
}

const keyOf = (inputs: readonly ShareAnswerInput[]) => JSON.stringify(inputs);

/**
 * "Before I can quote" on the client's page, answerable: each question's options as choices, "In my own
 * words", and one "Send answers" for the lot. Answers can be changed and sent again until the link expires.
 */
export function AnswerSection({
  section,
  shareId,
  sent,
  expiresAt,
  onSent,
}: {
  section: BriefSection;
  shareId: string;
  /** What the client already sent (from the server). */
  sent: readonly ShareAnswer[];
  expiresAt: string;
  onSent: (answers: ShareAnswer[]) => void;
}) {
  const { t } = useTranslation();
  const items = section.items ?? [];
  const questions = items.filter(isQuestion);
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(
      sent.flatMap((answer) => {
        const item = questions.find((q) => q.id === answer.questionId);
        return item ? [[item.id, draftOf(item, answer)]] : [];
      }),
    ),
  );
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | SendFailure>('idle');
  const inputs = questions
    .map((item) => inputOf(item, drafts[item.id]))
    .filter((input): input is ShareAnswerInput => input !== undefined);
  const sentKey = keyOf(
    sent.map(({ questionId, text, choice }) => ({
      questionId,
      text,
      ...(choice !== undefined ? { choice } : {}),
    })),
  );
  const dirty = keyOf(inputs) !== sentKey;
  const tooLong = inputs.some((input) => input.text.length > MAX);
  const expired = status === 'expired' || status === 'missing';

  const set = (id: string, draft: Draft) => {
    setDrafts((current) => ({ ...current, [id]: draft }));
    if (status !== 'sending' && !expired) setStatus('idle');
  };
  const send = async () => {
    setStatus('sending');
    const result = await sendAnswers(shareId, inputs);
    if (result.state === 'sent') {
      onSent(result.answers.answers);
      setStatus('sent');
    } else {
      setStatus(result.state);
    }
  };

  let number = 0;
  return (
    <section id="answers" className="grid scroll-mt-6 gap-3">
      <SectionHeading>{section.heading}</SectionHeading>
      <ul className="grid gap-2.5">
        {items.map((item) =>
          isQuestion(item) ? (
            <AnswerItem
              key={item.id}
              item={item}
              number={++number}
              draft={drafts[item.id]}
              onChange={(draft) => set(item.id, draft)}
              disabled={expired}
            />
          ) : (
            <li key={item.id} className="rounded-md bg-surface/60 px-4 py-3">
              <span className="font-medium">{item.text}:</span> {item.detail}
            </li>
          ),
        )}
      </ul>
      {questions.length > 0 && (
        <div className="grid gap-3 rounded-md bg-accent-soft p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm" aria-live="polite">
              <span className="font-semibold">
                {t('answer.progress', { answered: inputs.length, total: questions.length })}
              </span>
              {' · '}
              <span className="text-text-muted">
                {!dirty && sent.length ? t('answer.sent') : t('answer.unsent')}
              </span>
            </p>
            <Button
              className="w-full sm:w-auto"
              leading={<Send className="size-4" />}
              disabled={!dirty || !inputs.length || tooLong || status === 'sending' || expired}
              onClick={() => void send()}
            >
              {status === 'sending'
                ? t('answer.sending')
                : sent.length
                  ? t('answer.update')
                  : t('answer.send')}
            </Button>
          </div>
          <p className="text-xs text-text-muted">{t('answer.hidden')}</p>
        </div>
      )}
      {tooLong && <Banner tone="warning">{t('answer.tooLong', { max: MAX })}</Banner>}
      {status === 'sent' && (
        <Banner tone="success" title={t('answer.sentTitle')}>
          {t('answer.sentBody', { when: timeUntil(expiresAt) })}
        </Banner>
      )}
      {(status === 'error' || status === 'limited' || expired) && (
        <Banner tone="warning">
          {t(
            expired ? 'answer.expired' : status === 'limited' ? 'answer.limited' : 'answer.failed',
          )}
        </Banner>
      )}
    </section>
  );
}

function AnswerItem({
  item,
  number,
  draft,
  onChange,
  disabled,
}: {
  item: BriefItem;
  number: number;
  draft: Draft | undefined;
  onChange: (draft: Draft) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const options = item.options ?? [];
  const canOwn = item.allowOther || options.length === 0;
  const own = options.length === 0 || Boolean(draft?.own);
  const picked = draft?.own ? undefined : draft?.choice;
  const detail = picked !== undefined && NEEDS_DETAIL.test(options[picked] ?? '');
  return (
    <li className="grid gap-3 rounded-md bg-surface/60 px-4 py-4">
      <div className="flex items-start gap-x-2.5">
        <span className="min-w-5 font-medium text-text-subtle tabular-nums">{number}.</span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="text-meta font-semibold tracking-wide text-text-muted uppercase">
            {item.text}
          </span>
          <span id={`${id}-q`} className="font-medium">
            {item.question}
          </span>
        </span>
      </div>
      <div className="grid gap-3 sm:pl-7.5">
        {item.quote && <p className="font-display text-quote text-text-muted">“{item.quote}”</p>}
        {item.detail && <p className="text-sm text-text-muted">{item.detail}</p>}
        {options.length > 0 && (
          <fieldset className="min-w-0" disabled={disabled}>
            <legend className="sr-only">{item.question}</legend>
            <div className="flex flex-wrap gap-2">
              {options.map((option, index) => (
                <Choice
                  key={option}
                  name={id}
                  checked={picked === index}
                  onChange={() => onChange({ choice: index, text: '' })}
                >
                  {option}
                </Choice>
              ))}
              {canOwn && (
                <Choice
                  name={id}
                  checked={Boolean(draft?.own)}
                  onChange={() => onChange({ own: true, text: draft?.text ?? '' })}
                >
                  {t('answer.other')}
                </Choice>
              )}
            </div>
          </fieldset>
        )}
        {own && canOwn && (
          <TextArea
            label={t('answer.otherLabel')}
            hideLabel={options.length > 0}
            aria-describedby={`${id}-q`}
            value={draft?.text ?? ''}
            onChange={(e) => onChange({ own: true, text: e.target.value })}
            minRows={2}
            maxRows={6}
            maxLength={MAX}
            disabled={disabled}
          />
        )}
        {detail && (
          <TextField
            label={t('answer.detailLabel')}
            value={draft?.text ?? ''}
            onChange={(e) => onChange({ choice: picked!, text: e.target.value })}
            maxLength={MAX}
            disabled={disabled}
          />
        )}
        {item.send && (
          <p className="flex items-start gap-1.5 text-sm">
            <Paperclip aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-text-muted" />
            <span>
              <span className="font-medium">{t('brief.pleaseSend')}</span> {item.send}
            </span>
          </p>
        )}
      </div>
    </li>
  );
}

/** One answer option: a real radio button, drawn as a chip (44px tall for thumbs). */
function Choice({
  name,
  checked,
  onChange,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cx(
        'relative inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm transition-colors duration-150 has-[:focus-visible]:shadow-focus has-[:disabled]:cursor-default has-[:disabled]:opacity-60',
        checked
          ? 'bg-accent text-accent-contrast'
          : 'bg-bg text-text shadow-key hover:bg-surface-2',
      )}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      {children}
    </label>
  );
}
