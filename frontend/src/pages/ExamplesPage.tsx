import { MessagesSquare, Mic } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageTitle } from '../components/PageTitle';
import { SkeletonCard } from '../components/ui/States';
import type { SampleInfo } from '../lib/samples';
import { loadSampleIndex, sampleAnalysisId } from '../lib/samples';
import '../i18n/extra';

/** Examples (docs/04 §5.6): the sample requests, analysed ahead of time so each opens instantly. */
export function ExamplesPage() {
  const { t } = useTranslation();
  const [samples, setSamples] = useState<SampleInfo[] | null>(null);
  useEffect(() => {
    void loadSampleIndex().then(setSamples, () => setSamples([]));
  }, []);
  return (
    <section className="mx-auto grid w-full max-w-content gap-6">
      <PageTitle title={t('pages.examples.title')} />
      <header className="grid gap-2">
        <h1 className="font-display-tight text-2xl md:text-3xl">{t('pages.examples.title')}</h1>
        <p className="text-text-muted">{t('pages.examples.body')}</p>
      </header>
      {samples === null ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {samples.map((sample) => (
            <li key={sample.id}>
              <Link
                to={`/app/review/${sampleAnalysisId(sample.id)}`}
                className="grid h-full content-start gap-3 rounded-lg bg-bg p-5 shadow-card transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-float"
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="font-medium">{sample.title}</span>
                  {sample.kind === 'voice' && (
                    <Mic
                      aria-label={t('examples.voice')}
                      className="size-4 shrink-0 text-confirmed"
                    />
                  )}
                  {sample.kind === 'chat' && (
                    <MessagesSquare
                      aria-label={t('examples.chat')}
                      className="size-4 shrink-0 text-confirmed"
                    />
                  )}
                </span>
                <span className="line-clamp-2 font-display text-quote text-text-muted">
                  “{sample.excerpt}”
                </span>
                <span className="flex flex-wrap gap-1.5">
                  {sample.mode === 'client' && (
                    <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
                      {t('examples.clientMode')}
                    </span>
                  )}
                  {sample.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-surface px-2.5 py-0.5 text-xs text-text-muted"
                    >
                      {tag}
                    </span>
                  ))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
