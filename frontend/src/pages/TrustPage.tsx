import type { TrustMetric, TrustResponse, TrustRow, TrustRun } from '@briefready/shared';
import { coachingFor, TrustResponseSchema } from '@briefready/shared';
import { CheckCircle2, CircleSlash, ExternalLink, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { PageTitle } from '../components/PageTitle';
import { Button } from '../components/ui/Button';
import { EmptyState, ErrorState, SkeletonCard } from '../components/ui/States';
import { apiUrl } from '../lib/api-url';
import { cx } from '../lib/cx';
import { relativeDate } from '../lib/display';

const REPO = 'https://github.com/VyomVyas4765/briefready';

type Loaded = { state: 'ok'; data: TrustResponse } | { state: 'loading' | 'error' };

/**
 * The public Trust report: how BriefReady does on a labelled set of fictional requests, re-run with the real
 * AI by CI after every change to the engine. The numbers come straight from the runs; none are typed in.
 */
export function TrustPage() {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  // The free API host may be asleep: allow it time to wake.
  const fetchReport = () =>
    fetch(apiUrl('/api/trust'), { signal: AbortSignal.timeout(60_000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((body) => {
        const parsed = TrustResponseSchema.safeParse(body);
        setLoaded(parsed.success ? { state: 'ok', data: parsed.data } : { state: 'error' });
      })
      .catch(() => setLoaded({ state: 'error' }));
  useEffect(() => {
    void fetchReport();
  }, []);
  const load = () => {
    setLoaded({ state: 'loading' });
    void fetchReport();
  };

  return (
    <article className="mx-auto grid max-w-content grid-cols-[minmax(0,1fr)] gap-10 px-(--margin) py-12 md:py-16">
      <PageTitle title="Trust report" />
      <header data-tour="trust" className="grid max-w-[65ch] gap-4">
        <h1 className="font-display-tight text-3xl md:text-4xl">Trust report</h1>
        <p className="text-lg text-text-muted">
          How BriefReady does on a labelled set of fictional client requests, analysed with the real
          AI every time the engine changes. These numbers come straight from the latest run. Nobody
          types them in.
        </p>
      </header>
      {loaded.state === 'loading' && (
        <div
          className="grid gap-4"
          role="status"
          aria-label="Loading the latest run"
          data-tour-wait=""
        >
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}
      {loaded.state === 'error' && (
        <ErrorState
          title="The report couldn't be loaded."
          actions={<Button onClick={load}>Try again</Button>}
        >
          The server may be waking up. Try again in a moment.
        </ErrorState>
      )}
      {loaded.state === 'ok' && <Report data={loaded.data} />}
      <HowWeMeasure />
    </article>
  );
}

function Report({ data }: { data: TrustResponse }) {
  const latest = data.runs[0];
  if (!latest) {
    return (
      <EmptyState title="No runs yet.">
        The first run appears here after the next change to the engine.
      </EmptyState>
    );
  }
  const targets = latest.metrics.filter((m) => !m.informational);
  const met = targets.filter((m) => m.pass).length;
  return (
    <>
      <section
        aria-labelledby="latest"
        data-tour="trust-latest"
        className="grid gap-5 rounded-xl bg-bg p-5 shadow-card md:p-8"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 id="latest" className="font-display-tight text-2xl">
            Latest run: {met} of {targets.length} targets met
          </h2>
          <RunFacts run={latest} />
        </div>
        <div
          role="region"
          aria-label="Measures, scrolls sideways"
          // A table that scrolls sideways must be reachable by keyboard (WCAG 2.1.1; axe:
          // scrollable-region-focusable).
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          className="relative -mx-5 overflow-x-auto px-5 md:mx-0 md:px-0"
        >
          <table className="w-full min-w-[36rem] text-left text-sm">
            <caption className="sr-only">
              Each measure in the latest run, against its target
            </caption>
            <thead className="text-text-muted">
              <tr className="border-b border-border">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Measure
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Result
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Target
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Status
                </th>
                <th scope="col" className="py-2 font-medium">
                  Trend
                </th>
              </tr>
            </thead>
            <tbody>
              {latest.metrics.map((metric) => (
                <tr key={metric.key} className="border-b border-border/60 align-top">
                  <th scope="row" className="py-3 pr-4 font-normal">
                    {metric.label}
                  </th>
                  <td className="py-3 pr-4 font-medium tabular-nums">{result(metric)}</td>
                  <td className="py-3 pr-4 text-text-muted tabular-nums">{metric.target}</td>
                  <td className="py-3 pr-4">
                    <Status metric={metric} />
                  </td>
                  <td className="py-3">
                    <Trend runs={data.runs} metricKey={metric.key} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {latest.rows && <Cases rows={latest.rows} />}
      <Feedback data={data} />
    </>
  );
}

function RunFacts({ run }: { run: TrustRun }) {
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-text-muted">
      <span title={new Date(run.at).toLocaleString('en-IN')}>{relativeDate(run.at)}</span>
      <span>· {run.cases} requests</span>
      <span>· AI: {run.ai}</span>
      {run.commit && (
        <a
          href={`${REPO}/commit/${run.commit}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
        >
          · code {run.commit.slice(0, 7)} <ExternalLink aria-hidden="true" className="size-3" />
        </a>
      )}
      {run.runUrl && (
        <a
          href={run.runUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
        >
          · run log <ExternalLink aria-hidden="true" className="size-3" />
        </a>
      )}
    </p>
  );
}

const result = (m: TrustMetric) =>
  m.unit === 'ms'
    ? `${(m.value / 1000).toFixed(1)} s`
    : m.unit === 'percent'
      ? `${m.value}%${m.total !== undefined ? ` (${m.hit} of ${m.total})` : ''}`
      : String(m.value);

/** The status in words, with a shape: never colour alone. */
function Status({ metric }: { metric: TrustMetric }) {
  const [icon, word, tone] = metric.informational
    ? [<Minus key="i" />, 'Reported', 'text-text-muted']
    : metric.pass
      ? [<CheckCircle2 key="i" />, 'Pass', 'text-confirmed']
      : [<CircleSlash key="i" />, 'Below target', 'text-missing'];
  return (
    <span className={cx('inline-flex items-center gap-1.5 font-medium', tone)}>
      <span aria-hidden="true" className="inline-flex [&>svg]:size-4">
        {icon}
      </span>
      {word}
    </span>
  );
}

/** A small line of the metric across runs (oldest to newest), with the change in words for screen readers. */
function Trend({ runs, metricKey }: { runs: readonly TrustRun[]; metricKey: string }) {
  const values = [...runs]
    .reverse()
    .map((run) => run.metrics.find((m) => m.key === metricKey)?.value)
    .filter((v): v is number => v !== undefined);
  if (values.length < 2) return <span className="text-text-subtle">First run</span>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * 96 + 2},${22 - ((v - min) / span) * 18}`)
    .join(' ');
  return (
    <span className="inline-flex items-center gap-2">
      <svg viewBox="0 0 100 24" className="h-6 w-24" aria-hidden="true">
        <polyline points={points} fill="none" strokeWidth="2" className="stroke-accent" />
      </svg>
      <span className="sr-only">
        From {values[0]} to {values.at(-1)} over {values.length} runs
      </span>
    </span>
  );
}

const GROUP = { sample: 'Sample', edge: 'Edge case', case: 'Labelled request' } as const;

function Cases({ rows }: { rows: TrustRow[] }) {
  const failed = rows.filter((r) => !r.passed).length;
  return (
    <details className="group rounded-xl bg-bg shadow-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 py-3 font-medium select-none hover:bg-surface/60 md:px-8 [&::-webkit-details-marker]:hidden">
        Every request in the latest run ({rows.length - failed} match every label, {failed} differ)
      </summary>
      <div
        role="region"
        aria-label="Requests, scrolls sideways"
        // A table that scrolls sideways must be reachable by keyboard (WCAG 2.1.1; axe:
        // scrollable-region-focusable).
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className="relative overflow-x-auto px-5 pb-5 md:px-8"
      >
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">Each request in the latest run</caption>
          <thead className="text-text-muted">
            <tr className="border-b border-border">
              <th scope="col" className="py-2 pr-4 font-medium">
                Request
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Kind
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Time
              </th>
              <th scope="col" className="py-2 font-medium">
                Result
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-border/60 align-top">
                <th scope="row" className="py-2.5 pr-4 font-normal">
                  {row.id}
                </th>
                <td className="py-2.5 pr-4 text-text-muted">{GROUP[row.group]}</td>
                <td className="py-2.5 pr-4 text-text-muted tabular-nums">
                  {(row.ms / 1000).toFixed(1)} s{row.engineMode === 'rules' ? ' (quick mode)' : ''}
                </td>
                <td className="py-2.5">
                  {row.passed ? (
                    <span className="font-medium text-confirmed">Matches every label</span>
                  ) : (
                    <ul className="grid gap-0.5">
                      {row.failures.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Feedback({ data }: { data: TrustResponse }) {
  return (
    <section aria-labelledby="feedback" className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <h2 id="feedback" className="font-display-tight text-2xl">
        Marked “Not useful”
      </h2>
      <p className="max-w-[65ch] text-text-muted">
        On the Review screen, any flag can be marked “Not useful”. Only the kind of flag is counted
        (and, for a word, which word), never the request itself. The most-dismissed ones are the
        first to be tuned.
      </p>
      {data.feedback.length ? (
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {data.feedback.map((f) => (
            <li
              key={`${f.flagType}-${f.lexiconTermId ?? ''}`}
              className="flex items-baseline justify-between gap-3 rounded-md bg-bg px-4 py-2.5 shadow-card"
            >
              <span>
                {coachingFor(f.flagType).title}
                {f.lexiconTermId && <span className="text-text-muted"> · “{f.lexiconTermId}”</span>}
              </span>
              <span className="font-medium tabular-nums">{f.count}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-md bg-surface px-4 py-3 text-text-muted">Nothing marked yet.</p>
      )}
    </section>
  );
}

function HowWeMeasure() {
  const item = (title: string, body: ReactNode) => (
    <li>
      <span className="font-medium">{title}.</span> {body}
    </li>
  );
  return (
    <section aria-labelledby="how" className="grid max-w-[65ch] gap-4">
      <h2 id="how" className="font-display-tight text-2xl">
        How we measure
      </h2>
      <p>
        The labelled set is about 60 fictional requests: the{' '}
        <a
          href={`${REPO}/blob/main/data/samples.json`}
          className="text-accent underline underline-offset-2"
        >
          samples
        </a>{' '}
        you can open in the app, the{' '}
        <a
          href={`${REPO}/blob/main/data/edge-cases.json`}
          className="text-accent underline underline-offset-2"
        >
          edge cases
        </a>{' '}
        (gibberish, code, instructions aimed at the AI…) and{' '}
        <a
          href={`${REPO}/blob/main/data/eval-cases.json`}
          className="text-accent underline underline-offset-2"
        >
          more requests
        </a>{' '}
        in English, Hinglish and Hindi. Each carries labels written before running the engine: what
        should be unclear, which decisions are missing, whether it's a project request at all.
      </p>
      <ul className="grid list-disc gap-2 pl-5">
        {item(
          'Quotes verified',
          "every quote shown must be found, character for character, in the client's message. Any miss is a bug.",
        )}
        {item(
          'Ungrounded points',
          'a confirmed point may not contain a number or name its quote doesn’t: “₹20,000” must come from the client.',
        )}
        {item('At most 7 questions', 'the client gets a short list, not a questionnaire.')}
        {item(
          'Unclear and missing found',
          'the share of labelled vague phrases and missing decisions the engine flagged (recall).',
        )}
        {item(
          'Is it a request',
          'thank-you notes, invoices and gibberish must not become briefs; real requests must.',
        )}
        {item(
          'Time',
          'from the moment the server gets the request to the full analysis, on the free AI tiers.',
        )}
      </ul>
      <p className="text-text-muted">
        Limits, plainly: the labels are ours, so a “miss” can be a fair difference of opinion; the
        AI runs on free tiers, so a busy primary model means the backup answers (shown as “AI”); and
        60 requests is a small set. It grows as people mark flags “Not useful”. The code that runs
        it is{' '}
        <a
          href={`${REPO}/blob/main/scripts/eval.ts`}
          className="text-accent underline underline-offset-2"
        >
          scripts/eval.ts
        </a>
        .
      </p>
      <p>
        <Link to="/app" className="font-medium text-accent hover:underline">
          Try BriefReady on your own request →
        </Link>
      </p>
    </section>
  );
}
