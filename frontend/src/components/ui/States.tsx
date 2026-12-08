import { AlertCircle, CheckCircle2, Info, WifiOff, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

export type BannerTone = 'info' | 'quick' | 'offline' | 'warning' | 'success';

const BANNER: Record<BannerTone, { box: string; icon: ReactNode }> = {
  info: { box: 'bg-accent-soft text-text', icon: <Info className="text-accent" /> },
  quick: { box: 'bg-unclear-bg text-text', icon: <Zap className="text-unclear" /> },
  offline: { box: 'bg-surface-2 text-text', icon: <WifiOff className="text-text-muted" /> },
  warning: { box: 'bg-missing-bg text-text', icon: <AlertCircle className="text-missing" /> },
  success: { box: 'bg-confirmed-bg text-text', icon: <CheckCircle2 className="text-confirmed" /> },
};

/** A calm notice in a soft tint: quick mode, offline, truncated input, "this one's in good shape". */
export function Banner({
  tone = 'info',
  title,
  children,
  action,
  className,
}: {
  tone?: BannerTone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const style = BANNER[tone];
  return (
    <div
      role={tone === 'warning' ? 'alert' : 'status'}
      className={cx(
        'flex flex-wrap items-start gap-x-3 gap-y-2 rounded-md px-4 py-3 text-sm',
        style.box,
        className,
      )}
    >
      <span aria-hidden="true" className="mt-0.5 inline-flex shrink-0 [&>svg]:size-[18px]">
        {style.icon}
      </span>
      <div className="min-w-0 flex-1 basis-56">
        {title && <p className="font-semibold">{title}</p>}
        {children && (
          <div className={cx(title ? 'mt-0.5' : undefined, 'text-text-muted')}>{children}</div>
        )}
      </div>
      {action && <div className="ml-auto shrink-0 self-center">{action}</div>}
    </div>
  );
}

/** For lists with nothing in them yet: an illustration slot, one line, and what to do next. */
export function EmptyState({
  art,
  title,
  level = 2,
  children,
  actions,
  className,
}: {
  art?: ReactNode;
  title: ReactNode;
  /** 1 when the empty state is the whole page. */
  level?: 1 | 2;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        'mx-auto grid max-w-md justify-items-center gap-4 px-4 py-12 text-center',
        className,
      )}
    >
      {art && <div className="mb-2 text-accent">{art}</div>}
      {level === 1 ? (
        <h1 className="font-display-tight text-2xl">{title}</h1>
      ) : (
        <h2 className="font-display-tight text-xl">{title}</h2>
      )}
      {children && <div className="text-text-muted">{children}</div>}
      {actions && <div className="mt-2 flex flex-wrap justify-center gap-2.5">{actions}</div>}
    </div>
  );
}

/** When something failed: no stack traces, just what happened in plain words and a next step. */
export function ErrorState({
  title,
  children,
  actions,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cx(
        'mx-auto grid max-w-md justify-items-center gap-3 px-4 py-12 text-center',
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-full bg-missing-bg text-missing">
        <AlertCircle aria-hidden="true" className="size-6" />
      </span>
      <h2 className="font-display-tight text-xl">{title}</h2>
      {children && <div className="text-text-muted">{children}</div>}
      {actions && <div className="mt-2 flex flex-wrap justify-center gap-2.5">{actions}</div>}
    </div>
  );
}

/** A loading placeholder with a slow shimmer. Purely visual: the surrounding region says what is loading. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'block animate-[shimmer_1.6s_ease-in-out_infinite] rounded-sm bg-[linear-gradient(90deg,var(--color-surface-2)_0%,var(--color-surface)_50%,var(--color-surface-2)_100%)] bg-[length:200%_100%]',
        className,
      )}
    />
  );
}

/** A skeleton shaped like an item card, used while piles stream in. */
export function SkeletonCard() {
  return (
    <div aria-hidden="true" className="grid gap-3 rounded-lg bg-bg p-5 shadow-card">
      <Skeleton className="h-6 w-28 rounded-full" />
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-12 w-full rounded-md" />
      <Skeleton className="h-4 w-1/3" />
    </div>
  );
}
