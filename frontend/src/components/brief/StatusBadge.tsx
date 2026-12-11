import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';

export type BadgeStatus = 'confirmed' | 'unclear' | 'missing' | 'assumption' | 'tbc' | 'later';

const STYLE: Record<BadgeStatus, string> = {
  confirmed: 'bg-confirmed-bg text-confirmed',
  unclear: 'bg-unclear-bg text-unclear',
  missing: 'bg-missing-bg text-missing',
  assumption: 'bg-assumption-bg text-assumption',
  tbc: 'bg-tbc-bg text-tbc shadow-control',
  later: 'bg-surface-2 text-text-muted',
};

/**
 * The line glyph that goes with each status, so it never relies on colour alone (docs/05 §4): solid for
 * Confirmed, wavy for Unclear, dotted for Missing, dashed for Assumption, a ring for To be confirmed, an
 * arrow for Later.
 */
export function StatusGlyph({ status, className }: { status: BadgeStatus; className?: string }) {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeLinecap: 'round' as const,
    strokeWidth: 2,
  };
  return (
    <svg
      viewBox="0 0 16 8"
      aria-hidden="true"
      className={cx('h-2 w-4 shrink-0 overflow-visible', className)}
    >
      {status === 'confirmed' && <path d="M1 4h14" {...common} />}
      {status === 'unclear' && <path d="M1 4q1.75-3.5 3.5 0t3.5 0 3.5 0 3.5 0" {...common} />}
      {status === 'missing' && (
        <path d="M2 4h12" {...common} strokeWidth={2.6} strokeDasharray="0 4" />
      )}
      {status === 'assumption' && <path d="M1 4h14" {...common} strokeDasharray="3 2.6" />}
      {status === 'tbc' && <circle cx="8" cy="4" r="3" {...common} strokeWidth={1.8} />}
      {status === 'later' && <path d="M1 4h12M10 1.5 13 4l-3 2.5" {...common} strokeWidth={1.8} />}
    </svg>
  );
}

/** Confirmed / Unclear / Missing / Assumption / To be confirmed, as a word + colour + line glyph. */
export function StatusBadge({
  status,
  clientMode = false,
  size = 'md',
  className,
  lng,
}: {
  status: BadgeStatus;
  /** Client mode uses the client's wording: Clear / Could be read different ways / Not in your request yet. */
  clientMode?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  /** A language other than the app's (a Hindi client copy). */
  lng?: string | undefined;
}) {
  const { t } = useTranslation(undefined, lng ? { lng } : {});
  const key =
    clientMode && (status === 'confirmed' || status === 'unclear' || status === 'missing')
      ? `status.client.${status}`
      : `status.${status}`;
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full font-semibold whitespace-nowrap',
        size === 'md'
          ? 'min-h-7 gap-1.5 pr-3 pl-2.5 text-meta'
          : 'min-h-6 gap-1 pr-2 pl-1.5 text-xs',
        STYLE[status],
        className,
      )}
    >
      <StatusGlyph status={status} className={size === 'sm' ? 'w-3' : undefined} />
      {t(key)}
    </span>
  );
}
