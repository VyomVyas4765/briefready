import type { Analysis } from '@briefready/shared';
import { coreMissing, decisionMaps } from '@briefready/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { BriefRow } from '../../db/db';
import { recentBriefs } from '../../db/db';
import { cx } from '../../lib/cx';
import { relativeDate, unmasker } from '../../lib/display';

const BAND_STYLE: Record<Analysis['readiness']['band'], string> = {
  not_ready: 'bg-missing-bg text-missing',
  almost: 'bg-unclear-bg text-unclear',
  ready: 'bg-confirmed-bg text-confirmed',
  not_applicable: 'bg-surface-2 text-text-muted',
};

/** The last three briefs on this device (hidden when there are none). */
export function RecentBriefs() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<BriefRow[]>([]);
  // Waits until the browser is idle: opening the database loads the storage library, which the page
  // doesn't need to appear.
  useEffect(() => {
    let alive = true;
    const load = () =>
      recentBriefs(3).then(
        (r) => alive && setRows(r),
        () => undefined,
      );
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(() => void load(), { timeout: 2000 })
      : window.setTimeout(() => void load(), 300);
    return () => {
      alive = false;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, []);
  if (!rows.length) return null;
  return (
    <div className="grid gap-3">
      <h2 className="text-sm font-medium text-text-muted">{t('home.recent')}</h2>
      <ul className="grid gap-3 sm:grid-cols-3">
        {rows.map((row) => (
          <li key={row.id}>
            <BriefCard row={row} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BriefCard({ row }: { row: BriefRow }) {
  return (
    <Link
      to={`/app/review/${row.id}`}
      className="grid h-full gap-2 rounded-lg bg-bg p-4 shadow-card transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-float"
    >
      <span className="line-clamp-2 font-medium">{unmasker(row.analysis)(row.title)}</span>
      <BriefMeta row={row} />
    </Link>
  );
}

/** A saved brief's type, age, readiness and counts: the same on Home and in My briefs. */
export function BriefMeta({ row }: { row: BriefRow }) {
  const { t } = useTranslation();
  const a = row.analysis;
  const count = (status: string) => a.points.filter((p) => p.status === status).length;
  const typeLabel = decisionMaps.projectTypes.find((p) => p.id === row.projectType)?.label ?? '';
  return (
    <>
      <span className="text-meta text-text-muted">
        {typeLabel} · {relativeDate(row.updatedAt)}
        {a.mode === 'client' ? ` · ${t('briefs.clientMode')}` : ''}
      </span>
      <span className="flex flex-wrap items-center gap-2 text-meta text-text-muted">
        <span
          className={cx('rounded-full px-2 py-0.5 text-xs font-semibold', BAND_STYLE[row.band])}
        >
          {t(`readiness.${row.band}`)}
        </span>
        {t('home.counts', {
          confirmed: count('confirmed'),
          unclear: count('unclear'),
          missing: coreMissing(a).length,
        })}
      </span>
    </>
  );
}
