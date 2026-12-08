import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cx } from '../lib/cx';

/** The mark: an ink-blue tile with three lines (solid, wavy, short), a brief with one unclear word. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'grid size-[30px] shrink-0 place-items-center rounded-mark bg-accent shadow-mark',
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-[19px] fill-none stroke-white"
        strokeWidth={2}
        strokeLinecap="round"
      >
        <path d="M6 7.5h12" />
        <path d="M6 12q1.5-2.6 3 0t3 0 3 0 3 0" />
        <path d="M6 16.5h7" />
      </svg>
    </span>
  );
}

/** Mark + wordmark, linking home. */
export function Brand({ to = '/', className }: { to?: string; className?: string }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className={cx('inline-flex min-h-11 items-center gap-2.5 rounded-sm', className)}>
      <BrandMark />
      <span className="font-display-tight text-wordmark leading-none">{t('app.name')}</span>
    </Link>
  );
}
