import type { AnalysisInput } from '@briefready/shared';
import { unmask } from '@briefready/shared';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';
import type { Mark, MarkKind } from '../../lib/display';
import { markRuns } from '../../lib/display';
import { maskedCounts } from '../../lib/selection';
import { MomentButton } from '../media/MediaPanel';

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
      // Each run carries its position in the masked text, so a text selection can be mapped back to it
      // (lib/selection.ts). Runs holding a masked value show different text, so their edges snap.
      const shown = u(run.text);
      const position = {
        'data-start': run.start,
        'data-len': run.text.length,
        'data-exact': shown === run.text ? '1' : '0',
      };
      if (!run.mark)
        return (
          <span key={run.start} {...position}>
            {shown}
          </span>
        );
      const pulsing = pulse && run.start < pulse.end && pulse.start < run.start + run.text.length;
      const mark = run.mark;
      const className = cx(
        // Spaces at a run's edges stay (a button would drop them: "around20-25k").
        'rounded-xs whitespace-pre-wrap underline underline-offset-[5px] [text-decoration-skip-ink:none]',
        MARK_STYLE[mark.kind],
        pulsing && 'animate-[pulse-ring_0.6s_ease-out_2] bg-accent-soft',
      );
      if (mark.pointId && onPoint) {
        return (
          <button
            key={run.start}
            type="button"
            data-span={run.start}
            {...position}
            onClick={() => {
              // A drag that selects words shouldn't also count as a tap on them.
              if (!window.getSelection()?.isCollapsed) return;
              onPoint(mark.pointId!);
            }}
            className={cx(className, 'cursor-pointer text-left select-text hover:bg-surface-2')}
          >
            {shown}
          </button>
        );
      }
      return (
        <mark
          key={run.start}
          data-span={run.start}
          {...position}
          className={cx(className, 'bg-transparent text-inherit')}
        >
          {shown}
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
                <span className="inline-flex items-center gap-1 text-xs text-text-subtle">
                  {client ? t('review.client') : u(message.sender)}
                  {message.startMs !== undefined || message.image !== undefined ? (
                    <MomentButton message={message} />
                  ) : (
                    message.at && ` · ${message.at}`
                  )}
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

/**
 * "Masked before analysis: 1 phone, 1 email", with a toggle to see what was hidden. The real values never
 * left this device; they are shown here only from the device's own copy.
 */
export function MaskedNote({ input }: { input: AnalysisInput }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const counts = maskedCounts(input);
  const parts = (['PHONE', 'EMAIL', 'UPI', 'NAME'] as const)
    .filter((kind) => counts[kind] > 0)
    .map((kind) => t(`mask.${kind}`, { count: counts[kind] }));
  if (!parts.length) return null;
  const entries = Object.entries(input.maskMap ?? {});
  return (
    <div className="grid gap-2 border-t border-text/8 pt-3 text-xs text-text-muted">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <ShieldCheck aria-hidden="true" className="size-3.5 text-confirmed" />
        <span>{t('mask.summary', { list: parts.join(', ') })}</span>
        {entries.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="min-h-8 font-medium text-accent hover:underline"
          >
            {open ? t('mask.hide') : t('mask.show')}
          </button>
        )}
      </p>
      {open && (
        <ul className="grid gap-1 rounded-md bg-surface p-3">
          {entries.map(([token, value]) => (
            <li key={token} className="flex flex-wrap gap-x-2">
              <code className="text-text-subtle">{token}</code>
              <span aria-hidden="true">→</span>
              <span className="text-text">{value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
