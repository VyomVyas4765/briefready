import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cx } from '../lib/cx';

/** The mark: the logo's quill, white on its blue tile. Used where the wordmark doesn't fit. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src="/brand/mark.png"
      alt=""
      width={30}
      height={30}
      className={cx('size-[30px] shrink-0 rounded-mark', className)}
    />
  );
}

/** The script wordmark with its quill, linking home. */
export function Brand({ to = '/', className }: { to?: string; className?: string }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className={cx('inline-flex min-h-11 items-center rounded-sm', className)}>
      <img
        src="/brand/wordmark.png"
        alt={t('app.name')}
        width={96}
        height={48}
        className="h-11 w-auto md:h-12"
      />
    </Link>
  );
}
