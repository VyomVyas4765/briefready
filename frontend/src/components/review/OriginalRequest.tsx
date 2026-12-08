import type { AnalysisInput } from '@briefready/shared';
import { unmask } from '@briefready/shared';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';
import type { Mark, MarkKind } from '../../lib/display';
import { markRuns } from '../../lib/display';

const MARK_STYLE: Record<MarkKind, string> = {
  confirmed: 'decoration-solid decoration-confirmed decoration-2',
  unclear: 'decoration-wavy decoration-unclear decoration-[1.5px]',
  risk: 'decoration-dotted decoration-missing decoration-[3px]',
  detail: 'decoration-solid decoration-accent decoration-2',
};

interface OriginalRequestProps {
  input: AnalysisInput;
  marks: readonly Mark[];
  /** Tapping the words behind a point focuses that point's card. */
  onPoint?: (pointId: string) => void;
  /** The span to flash (after tapping a quote chip). */
  pulse?: { start: number; end: number } | null;
  /** Show only the first lines (the phone's collapsed card). */
  clamp?: boolean;
  className?: string;
}

/**
 * The client's words, as they wrote them, with the underlines: solid where a point is Confirmed, wavy where
 * it could be read different ways, dotted for risks, blue for amounts and dates. Chats show each message
 * with who sent it. Underlines are explained by the legend; the words themselves stay plain text.
 */
export function OriginalRequest({
  input,
  marks,
  onPoint,
  pulse,
  clamp,
  className,
}: OriginalRequestProps) {
  const { t } = useTranslation();
  const u = (text: string) => unmask(text, input.maskMap);

  const renderText = (text: string, offset: number) =>
    markRuns(text, marks, offset).map((run) => {
      if (!run.mark) return <span key={run.start}>{u(run.text)}</span>;
      const pulsing = pulse && run.start < pulse.end && pulse.start < run.start + run.text.length;
      const mark = run.mark;
      const className = cx(
        'rounded-xs underline underline-offset-[5px] [text-decoration-skip-ink:none]',
        MARK_STYLE[mark.kind],
        pulsing && 'animate-[pulse-ring_0.6s_ease-out_2] bg-accent-soft',
      );
      if (mark.pointId && onPoint) {
        return (
          <button
            key={run.start}
            type="button"
            data-span={run.start}
            onClick={() => onPoint(mark.pointId!)}
            className={cx(className, 'cursor-pointer text-left hover:bg-surface-2')}
          >
            {u(run.text)}
          </button>
        );
      }
      return (
        <mark
          key={run.start}
          data-span={run.start}
          className={cx(className, 'bg-transparent text-inherit')}
        >
          {u(run.text)}
        </mark>
      );
    });

  return (
    <div className={cx('grid gap-3', className)}>
      {input.kind === 'chat' && input.messages ? (
        <ol className={cx('grid gap-2.5', clamp && 'max-h-[7.5rem] overflow-hidden')}>
          {input.messages.map((message) => {
            const client = message.role === 'client';
            return (
              <li
                key={message.id}
                className={cx('grid gap-0.5', client ? 'justify-items-start' : 'justify-items-end')}
              >
                <span className="text-xs text-text-subtle">
                  {client ? t('review.client') : u(message.sender)}
                  {message.at ? ` · ${message.at}` : ''}
                </span>
                <p
                  className={cx(
                    'max-w-[92%] rounded-md px-3 py-2 font-display text-quote',
                    client
                      ? 'rounded-tl-xs bg-surface'
                      : 'rounded-tr-xs bg-surface-2 text-text-muted',
                  )}
                >
                  {message.span ? renderText(message.text, message.span.start) : u(message.text)}
                </p>
              </li>
            );
          })}
        </ol>
      ) : (
        <p
          className={cx(
            'font-display text-quote leading-[1.75] whitespace-pre-wrap',
            clamp && 'line-clamp-3',
          )}
        >
          {renderText(input.masked, 0)}
        </p>
      )}
    </div>
  );
}

/** What each underline means, so colour is never the only signal. */
export function MarkLegend() {
  const { t } = useTranslation();
  const items: Array<[MarkKind, string]> = [
    ['confirmed', t('review.legendConfirmed')],
    ['unclear', t('review.legendUnclear')],
    ['risk', t('review.legendRisk')],
    ['detail', t('review.legendDetail')],
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
      {items.map(([kind, label]) => (
        <li key={kind} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cx('underline underline-offset-[4px]', MARK_STYLE[kind])}
          >
            abc
          </span>
          {label}
        </li>
      ))}
    </ul>
  );
}
