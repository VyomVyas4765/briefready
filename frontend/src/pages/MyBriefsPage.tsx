import type { Analysis } from '@briefready/shared';
import { decisionMaps, newId } from '@briefready/shared';
import { Copy, ExternalLink, MoreHorizontal, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { PageTitle } from '../components/PageTitle';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { DropdownMenu } from '../components/ui/Overlays';
import { Select } from '../components/ui/Select';
import { EmptyState, SkeletonCard } from '../components/ui/States';
import { toast } from '../components/ui/Toaster';
import type { BriefRow } from '../db/db';
import { allBriefs, deleteBrief, saveBrief } from '../db/db';
import { cx } from '../lib/cx';
import { relativeDate, unmasker } from '../lib/display';
import type { SampleInfo } from '../lib/samples';
import { loadSampleIndex, sampleAnalysisId } from '../lib/samples';

type Band = Analysis['readiness']['band'];
type Sort = 'newest' | 'oldest' | 'readiness';

const BAND_STYLE: Record<Band, string> = {
  not_ready: 'bg-missing-bg text-missing',
  almost: 'bg-unclear-bg text-unclear',
  ready: 'bg-confirmed-bg text-confirmed',
  not_applicable: 'bg-surface-2 text-text-muted',
};
const BANDS: Band[] = ['not_ready', 'almost', 'ready'];

/** My briefs (docs/04 §5.5): everything saved on this device, searchable and sortable. */
export function MyBriefsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [rows, setRows] = useState<BriefRow[] | null>(null);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [band, setBand] = useState<Band | 'all'>('all');
  const [sort, setSort] = useState<Sort>('newest');
  const [samples, setSamples] = useState<SampleInfo[]>([]);

  const reload = () => allBriefs().then(setRows, () => setRows([]));
  useEffect(() => {
    void reload();
    void loadSampleIndex().then((all) => setSamples(all.filter((s) => s.featured)));
  }, []);

  const shown = useMemo(() => {
    if (!rows) return [];
    const q = query.trim().toLowerCase();
    const list = rows.filter((row) => {
      if (type !== 'all' && row.projectType !== type) return false;
      if (band !== 'all' && row.band !== band) return false;
      if (!q) return true;
      const text = row.analysis.input.raw ?? row.analysis.input.masked;
      return row.title.toLowerCase().includes(q) || text.toLowerCase().includes(q);
    });
    const score = (row: BriefRow) => row.analysis.readiness.score ?? -1;
    return list.sort((a, b) =>
      sort === 'oldest'
        ? a.updatedAt.localeCompare(b.updatedAt)
        : sort === 'readiness'
          ? score(b) - score(a)
          : b.updatedAt.localeCompare(a.updatedAt),
    );
  }, [rows, query, type, band, sort]);

  const duplicate = async (row: BriefRow) => {
    const now = new Date().toISOString();
    await saveBrief({
      ...row.analysis,
      id: newId(),
      title: t('briefs.copyTitle', { title: row.analysis.title }),
      createdAt: now,
      updatedAt: now,
    });
    toast(t('briefs.duplicated'));
    await reload();
  };
  const remove = async (row: BriefRow) => {
    await deleteBrief(row.id);
    await reload();
    toast(t('briefs.deleted'), {
      action: {
        label: t('ui.undo'),
        onClick: () => void saveBrief(row.analysis).then(reload),
      },
      duration: 6000,
    });
  };

  const types = rows ? [...new Set(rows.map((r) => r.projectType))] : [];

  return (
    <section className="mx-auto grid w-full max-w-content gap-6">
      <PageTitle title={t('pages.briefs.title')} />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display-tight text-2xl md:text-3xl">{t('pages.briefs.title')}</h1>
        <Button asChild>
          <Link to="/app">{t('nav.newBrief')}</Link>
        </Button>
      </header>

      {rows === null ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={t('briefs.emptyTitle')}
          actions={
            <>
              <Button asChild>
                <Link to="/app">{t('nav.newBrief')}</Link>
              </Button>
              {samples.map((s) => (
                <Chip key={s.id} onClick={() => navigate(`/app/review/${sampleAnalysisId(s.id)}`)}>
                  {s.chipLabel}
                </Chip>
              ))}
            </>
          }
        >
          {t('briefs.emptyBody')}
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-3">
            <label className="flex min-h-11 items-center gap-2.5 rounded-md bg-bg px-4 shadow-card focus-within:shadow-focus">
              <Search aria-hidden="true" className="size-4 text-text-muted" />
              <span className="sr-only">{t('briefs.search')}</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('briefs.searchPlaceholder')}
                className="min-w-0 flex-1 bg-transparent outline-none"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {(['all', ...BANDS] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  aria-pressed={band === b}
                  onClick={() => setBand(b)}
                  className={cx(
                    'min-h-10 rounded-full px-3.5 text-sm transition-colors',
                    band === b ? 'bg-text text-bg' : 'bg-bg text-text shadow-key hover:bg-surface',
                  )}
                >
                  {b === 'all' ? t('briefs.allReadiness') : t(`readiness.${b}`)}
                </button>
              ))}
              <div className="ml-auto flex flex-wrap gap-2">
                {types.length > 1 && (
                  <Select
                    label={t('briefs.type')}
                    inlineLabel
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    options={[
                      { value: 'all', label: t('briefs.allTypes') },
                      ...types.map((id) => ({
                        value: id,
                        label: decisionMaps.projectTypes.find((p) => p.id === id)?.label ?? id,
                      })),
                    ]}
                  />
                )}
                <Select
                  label={t('briefs.sort')}
                  inlineLabel
                  value={sort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                  options={[
                    { value: 'newest', label: t('briefs.newest') },
                    { value: 'oldest', label: t('briefs.oldest') },
                    { value: 'readiness', label: t('briefs.byReadiness') },
                  ]}
                />
              </div>
            </div>
          </div>

          {shown.length === 0 ? (
            <p className="rounded-lg bg-bg p-5 text-text-muted shadow-card">
              {t('briefs.noMatch')}
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((row) => (
                <li key={row.id}>
                  <BriefTile
                    row={row}
                    onDuplicate={() => void duplicate(row)}
                    onDelete={() => void remove(row)}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <p className="text-sm text-text-muted">{t('briefs.footer')}</p>
    </section>
  );
}

function BriefTile({
  row,
  onDuplicate,
  onDelete,
}: {
  row: BriefRow;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const a = row.analysis;
  const u = unmasker(a);
  const count = (status: string) => a.points.filter((p) => p.status === status).length;
  const typeLabel = decisionMaps.projectTypes.find((p) => p.id === row.projectType)?.label ?? '';
  return (
    <article className="relative grid h-full content-start gap-2 rounded-lg bg-bg p-4 pr-12 shadow-card transition-[transform,box-shadow] duration-200 focus-within:shadow-focus hover:-translate-y-0.5 hover:shadow-float">
      <Link
        to={`/app/review/${row.id}`}
        className="line-clamp-2 font-medium after:absolute after:inset-0 after:content-[''] focus:outline-none"
      >
        {u(row.title)}
      </Link>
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
          missing: a.missing.length,
        })}
      </span>
      <div className="absolute top-2 right-2 z-10">
        <DropdownMenu
          trigger={
            <button
              type="button"
              aria-label={t('briefs.menu', { title: u(row.title) })}
              className="grid size-10 place-items-center rounded-md text-text-muted hover:bg-surface hover:text-text"
            >
              <MoreHorizontal aria-hidden="true" className="size-4" />
            </button>
          }
          actions={[
            {
              label: t('briefs.open'),
              icon: <ExternalLink />,
              onSelect: () => navigate(`/app/review/${row.id}`),
            },
            { label: t('briefs.duplicate'), icon: <Copy />, onSelect: onDuplicate },
            { label: t('ui.delete'), icon: <Trash2 />, tone: 'danger', onSelect: onDelete },
          ]}
        />
      </div>
    </article>
  );
}
