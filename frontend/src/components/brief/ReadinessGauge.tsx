import type { Readiness } from '@briefready/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';

const BAND_STYLE: Record<Readiness['band'], { ring: string; badge: string }> = {
  not_ready: { ring: 'stroke-missing', badge: 'bg-missing-bg text-missing' },
  almost: { ring: 'stroke-unclear', badge: 'bg-unclear-bg text-unclear' },
  ready: { ring: 'stroke-confirmed', badge: 'bg-confirmed-bg text-confirmed' },
  not_applicable: { ring: 'stroke-border-strong', badge: 'bg-surface-2 text-text-muted' },
};

/**
 * Readiness 0–100 as a ring that fills once (600ms), the band in words, and the answers that would raise it
 * most. `compact` is the header version: ring and band only.
 */
export function ReadinessGauge({
  readiness,
  compact = false,
  onDriver,
  className,
}: {
  readiness: Readiness;
  compact?: boolean;
  /** Called with a driver's question id, e.g. to scroll to that question. */
  onDriver?: (questionId: string) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const score = readiness.score ?? 0;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(score));
    return () => cancelAnimationFrame(frame);
  }, [score]);
  const style = BAND_STYLE[readiness.band];
  const bandLabel = t(`readiness.${readiness.band}`);
  const size = compact ? 'size-14' : 'size-28';

  return (
    <div className={cx('grid gap-4', className)}>
      <div className="flex items-center gap-4">
        <div
          role="img"
          aria-label={
            readiness.score === null
              ? bandLabel
              : t('readiness.aria', { score: readiness.score, band: bandLabel })
          }
          className={cx('relative shrink-0', size)}
        >
          <svg viewBox="0 0 120 120" className="size-full -rotate-90">
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="none"
              strokeWidth={compact ? 12 : 10}
              className="stroke-surface-2"
            />
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="none"
              pathLength={100}
              strokeWidth={compact ? 12 : 10}
              strokeLinecap="round"
              strokeDasharray={`${shown} 100`}
              className={cx(style.ring, 'transition-[stroke-dasharray] duration-[600ms] ease-out')}
            />
          </svg>
          <span className="absolute inset-0 grid place-items-center text-center">
            <span className={cx('font-display leading-none', compact ? 'text-lg' : 'text-2xl')}>
              {readiness.score === null ? '–' : readiness.score}
            </span>
          </span>
        </div>
        <div className="grid gap-1">
          <span
            className={cx(
              'inline-flex min-h-7 w-fit items-center rounded-full px-3 text-meta font-semibold',
              style.badge,
            )}
          >
            {bandLabel}
          </span>
          {!compact && readiness.score !== null && (
            <span className="text-sm text-text-muted">{t('readiness.outOf')}</span>
          )}
        </div>
      </div>
      {!compact && readiness.drivers.length > 0 && (
        <ul className="grid gap-2 text-sm">
          {readiness.drivers.slice(0, 3).map((driver) => {
            const body = (
              <>
                <span className="font-semibold text-confirmed tabular-nums">
                  +{Math.round(driver.gain)}
                </span>{' '}
                {t('readiness.ifAnswered', { label: driver.label })}
              </>
            );
            return (
              <li key={driver.slotId}>
                {driver.questionId && onDriver ? (
                  <button
                    type="button"
                    onClick={() => onDriver(driver.questionId!)}
                    className="rounded-xs text-left hover:text-accent"
                  >
                    {body}
                  </button>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
