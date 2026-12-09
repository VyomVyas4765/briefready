import { Check, Crosshair } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Impact, Reading } from '@briefready/shared';
import { cx } from '../../lib/cx';

/** Impact 1–5 as five dots, the filled ones in ink. Announced as "Impact 4 of 5". */
export function ImpactDots({ value, className }: { value: Impact; className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      role="img"
      aria-label={t('brief.impact', { value })}
      className={cx('inline-flex items-center gap-[3px]', className)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <i
          key={n}
          className={cx(
            'size-[7px] rounded-full',
            n <= value ? 'bg-text' : 'bg-surface-2 shadow-dot',
          )}
        />
      ))}
    </span>
  );
}

/**
 * A quote from the client, in the serif (the client's words are always serif), with the code-verified mark.
 * Tapping it locates the words in the original request. A greyed line can show the message it replied to.
 */
export function QuoteChip({
  text,
  verified = true,
  context,
  onLocate,
  className,
}: {
  text: string;
  verified?: boolean;
  /** The freelancer's message a client's "yes" refers to. */
  context?: string;
  onLocate?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const body = (
    <>
      {context && (
        <span className="mb-1 block font-ui text-xs text-text-subtle">
          {t('brief.inReplyTo', { text: context })}
        </span>
      )}
      <span className="flex items-start justify-between gap-3.5">
        <span className="font-display text-quote text-text">“{text}”</span>
        {verified && (
          <span className="inline-flex shrink-0 items-center gap-1 pt-1 text-xs font-semibold text-confirmed">
            <Check aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
            {t('brief.verified')}
          </span>
        )}
      </span>
    </>
  );
  const box = 'block w-full rounded-md bg-surface px-3.5 py-2.5 text-left';
  if (!onLocate) return <blockquote className={cx(box, className)}>{body}</blockquote>;
  return (
    <button
      type="button"
      onClick={onLocate}
      className={cx(
        box,
        'group relative transition-colors duration-150 hover:bg-surface-2',
        className,
      )}
    >
      {/* The visible quote is the button's name (speech users say what they see); the action is added. */}
      {body}
      <span className="sr-only"> {t('brief.locateHint')}</span>
      <Crosshair
        aria-hidden="true"
        className="absolute -top-1.5 -right-1.5 size-5 rounded-full bg-bg p-0.5 text-text-muted opacity-0 shadow-pop transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </button>
  );
}

/** "2 of 4 readers: A clean, minimal look" rows, each with a four-dot meter. */
export function ReadingChips({
  readings,
  readers = 4,
  className,
}: {
  readings: readonly Reading[];
  readers?: number;
  className?: string;
}) {
  const { t } = useTranslation();
  // Readings from the word list (quick mode, or a known loaded word) have no reader counts: list them plainly.
  const counted = readings.some((r) => r.count > 0);
  return (
    <ul className={cx('grid gap-1.5', className)}>
      {!counted && <li className="text-meta text-text-muted">{t('brief.commonReadings')}</li>}
      {readings.map((reading) => (
        <li
          key={reading.text}
          className={cx(
            'items-center gap-3 rounded-md bg-surface px-3.5 py-2.5 text-sm',
            counted ? 'grid grid-cols-[1fr_auto_auto]' : 'flex',
          )}
        >
          <span>{reading.text}</span>
          {counted && (
            <>
              <span className="text-xs whitespace-nowrap text-text-muted tabular-nums">
                {t('brief.readersCount', { count: reading.count, total: readers })}
              </span>
              <span aria-hidden="true" className="inline-flex gap-[3px]">
                {Array.from({ length: readers }, (_, i) => (
                  <i
                    key={i}
                    className={cx(
                      'size-2 rounded-full',
                      i < reading.count ? 'bg-unclear' : 'bg-surface-2 shadow-dot',
                    )}
                  />
                ))}
              </span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
