import type { Readiness } from '@briefready/shared';
import { useEffect, useRef, useState } from 'react';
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
 * most. When the score changes (a client's answers applied), the number counts to the new score and a gain
 * shows as "+12" for a moment. `compact` is the header version: ring and band only.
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
  const [counted, setCounted] = useState(score);
  const [gain, setGain] = useState(0);
  const previous = useRef<number | null>(null);
  useEffect(() => {
    const from = previous.current;
    previous.current = score;
    const ring = requestAnimationFrame(() => setShown(score));
    if (from === null || from === score) {
      const frame = requestAnimationFrame(() => setCounted(score));
      return () => {
        cancelAnimationFrame(ring);
        cancelAnimationFrame(frame);
      };
    }
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = still ? 1 : Math.min(1, (now - start) / 600);
      setCounted(Math.round(from + (score - from) * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    let frame = requestAnimationFrame((now) => {
      if (score > from) setGain(score - from);
      tick(now);
    });
    const clear = window.setTimeout(() => setGain(0), 2400);
    return () => {
      cancelAnimationFrame(ring);
      cancelAnimationFrame(frame);
      window.clearTimeout(clear);
    };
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
              {readiness.score === null ? '–' : counted}
            </span>
          </span>
          {gain > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-3 animate-[fade-in_200ms_ease-out] rounded-full bg-confirmed-bg px-1.5 py-0.5 text-xs font-semibold text-confirmed tabular-nums"
            >
              +{gain}
            </span>
          )}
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
