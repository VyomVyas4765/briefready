import type { Analysis, CallLine, CallTopic, TopicState } from '@briefready/shared';
import {
  addChunk,
  askNext,
  callTopics,
  coreMissing,
  formatClock,
  prepareCallInput,
  rulesPipeline,
  toggleRole,
  unmask,
} from '@briefready/shared';
import { Check, Circle, CircleDot, Mic, PhoneOff } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { PageTitle } from '../components/PageTitle';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { Banner } from '../components/ui/States';
import { Checkbox, Switch } from '../components/ui/Toggles';
import { saveMedia } from '../db/db';
import { analyzeStream } from '../engine/analyzeClient';
import type { CallSession, Chunk } from '../lib/call';
import { canCall, canCaptureTab, startCall } from '../lib/call';
import { cx } from '../lib/cx';
import { marksFor, markRuns } from '../lib/display';
import { transcribe } from '../lib/media';
import { useBriefStore } from '../state/briefStore';
import '../i18n/extra';

/** How often the full AI analysis refreshes during a call (and only if something new was said). */
const AI_EVERY_MS = 60_000;

type Step = 'setup' | 'live' | 'ending' | 'empty';
type Problem = 'denied' | 'no_tab_audio' | 'unsupported' | null;

const BEST: Record<TopicState, number> = { open: 0, mentioned: 1, covered: 2 };

/**
 * The live call assistant (/app/call): consent first; then the call is transcribed in 10-second chunks,
 * masked on this device and analysed as it goes, with what to ask next and which topics are still open.
 * "End call" turns it into a normal brief, with the recording kept on this device.
 */
export function CallPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('setup');
  const [agreed, setAgreed] = useState(false);
  const [withTab, setWithTab] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const [lines, setLines] = useState<CallLine[]>([]);
  const [missed, setMissed] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [full, setFull] = useState<{ analysis: Analysis; count: number; at: number } | null>(null);
  const session = useRef<CallSession | null>(null);
  const inFlight = useRef(new Set<Promise<void>>());
  const linesRef = useRef(lines);
  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);

  // The clock, while live.
  useEffect(() => {
    if (step !== 'live') return;
    const timer = window.setInterval(() => {
      if (session.current) setElapsed(Date.now() - session.current.startedAt);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  // The full AI analysis, once a minute when something new was said.
  useEffect(() => {
    if (step !== 'live') return;
    let lastCount = 0;
    let running: { cancel: () => void } | null = null;
    const timer = window.setInterval(() => {
      const current = linesRef.current;
      if (running || current.length === lastCount || !current.some((l) => l.role === 'client')) {
        return;
      }
      lastCount = current.length;
      const count = current.length;
      running = analyzeStream(
        prepareCallInput(current, current.at(-1)?.endMs ?? 0),
        { mode: 'freelancer' },
        {
          onEvent: () => undefined,
          onFallback: () => undefined,
          onDone: (analysis) => setFull({ analysis, count, at: Date.now() }),
          onSettled: () => {
            running = null;
          },
        },
      );
    }, AI_EVERY_MS);
    return () => {
      window.clearInterval(timer);
      running?.cancel();
    };
  }, [step]);

  // Leaving the page mid-call stops the microphone.
  useEffect(() => () => void session.current?.stop(), []);

  const onChunk = (chunk: Chunk) => {
    const job = transcribe(chunk.blob, chunk.type, undefined, { call: true }).then((result) => {
      if (typeof result === 'string') setMissed((n) => n + 1);
      else setLines((current) => addChunk(current, { ...chunk, segments: result.segments }));
    });
    inFlight.current.add(job);
    void job.finally(() => inFlight.current.delete(job));
  };

  const start = async () => {
    setProblem(null);
    const started = await startCall({ withTab, onChunk });
    if (typeof started === 'string') return setProblem(started);
    session.current = started;
    setStep('live');
  };

  const end = async () => {
    const current = session.current;
    if (!current) return;
    setStep('ending');
    const recording = await current.stop();
    session.current = null;
    // The last chunks are still being transcribed: wait for them (but not forever).
    await Promise.race([
      Promise.allSettled([...inFlight.current]),
      new Promise((resolve) => setTimeout(resolve, 30_000)),
    ]);
    const final = linesRef.current;
    if (!final.length) return setStep('empty');
    const input = prepareCallInput(final, recording.durationMs);
    const id = useBriefStore.getState().analyse({ input, mode: 'freelancer' });
    void saveMedia({
      id,
      kind: 'audio',
      files: [{ blob: recording.blob, type: recording.type, name: 'call' }],
    }).catch(() => undefined);
    navigate(`/app/review/${id}`);
  };

  // The live picture: instant rules on every chunk, improved by the latest AI analysis.
  const quick = useMemo(
    () =>
      lines.length
        ? rulesPipeline(prepareCallInput(lines, lines.at(-1)!.endMs), {
            id: 'call-live',
            mode: 'freelancer',
          })
        : null,
    [lines],
  );
  const topics = useMemo(() => mergeTopics(quick, full?.analysis), [quick, full]);
  const next = useMemo(() => {
    const covered = new Set(topics.filter((t) => t.state === 'covered').map((t) => t.slotId));
    const pick = (a: Analysis | null | undefined) =>
      a && askNext({ questions: a.questions.filter((q) => !covered.has(q.slotId)) });
    return pick(full?.analysis) ?? pick(quick);
  }, [topics, full, quick]);

  if (step === 'setup' || step === 'empty') {
    return (
      <section className="mx-auto grid max-w-home gap-6">
        <PageTitle title={t('call.title')} />
        <div className="grid gap-2">
          <h1 className="font-display-tight text-2xl md:text-3xl">{t('call.title')}</h1>
          <p className="text-text-muted">{t('call.intro')}</p>
        </div>
        {step === 'empty' && <Banner tone="warning">{t('call.nothingHeard')}</Banner>}
        {!canCall() ? (
          <Banner tone="warning">{t('call.unsupported')}</Banner>
        ) : (
          <div data-tour="call" className="grid gap-5 rounded-xl bg-bg p-5 shadow-card md:p-6">
            <h2 className="font-medium">{t('call.beforeTitle')}</h2>
            <ul className="grid list-disc gap-2 pl-5 text-sm">
              <li>{t('call.consentTell')}</li>
              <li>{t('call.consentSent')}</li>
              <li>{t('call.consentDevice')}</li>
            </ul>
            <Checkbox label={t('call.agree')} checked={agreed} onChange={setAgreed} />
            {canCaptureTab() && (
              <Switch
                label={t('call.tab')}
                hint={t('call.tabHint')}
                checked={withTab}
                onChange={setWithTab}
              />
            )}
            {problem && <Banner tone="warning">{t(`call.problem.${problem}`)}</Banner>}
            <div>
              <Button
                size="lg"
                leading={<Mic className="size-5" />}
                disabled={!agreed}
                onClick={() => void start()}
              >
                {t('call.start')}
              </Button>
            </div>
          </div>
        )}
      </section>
    );
  }

  const confirmed = quick?.points.filter((p) => p.status === 'confirmed').length ?? 0;
  const unclear = quick?.points.filter((p) => p.status === 'unclear').length ?? 0;
  const missing = quick ? coreMissing(quick).length : 0;
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-5 pb-24 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:pb-0">
      <PageTitle title={t('call.title')} />
      <header className="flex flex-wrap items-center justify-between gap-3 lg:col-span-2">
        <h1 className="inline-flex items-center gap-2.5 font-display-tight text-2xl">
          <span aria-hidden="true" className="size-2.5 animate-pulse rounded-full bg-missing" />
          {t('call.listening', { time: formatClock(elapsed) })}
        </h1>
        <Button
          variant="danger"
          leading={
            step === 'ending' ? <Spinner className="size-4" /> : <PhoneOff className="size-4" />
          }
          disabled={step === 'ending'}
          onClick={() => void end()}
          className="max-lg:hidden"
        >
          {step === 'ending' ? t('call.ending') : t('call.end')}
        </Button>
      </header>

      <div className="grid content-start gap-3 rounded-xl bg-bg p-5 shadow-card">
        <h2 className="text-sm font-semibold text-text-muted">{t('call.transcript')}</h2>
        {!lines.length && <p className="text-text-muted">{t('call.waiting')}</p>}
        {missed > 0 && <Banner tone="warning">{t('call.missed', { count: missed })}</Banner>}
        <Transcript
          lines={lines}
          analysis={quick}
          onToggle={(id) => setLines((l) => toggleRole(l, id))}
        />
        {lines.length > 0 && <p className="text-xs text-text-subtle">{t('call.tapHint')}</p>}
      </div>

      <aside className="grid content-start gap-4">
        <div className="grid gap-2 rounded-xl bg-bg p-5 shadow-card">
          <h2 className="text-sm font-semibold text-text-muted">{t('call.askNext')}</h2>
          <p className="font-display text-xl leading-snug" aria-live="polite">
            {next ? unmask(next.text, quick?.input.maskMap) : t('call.askNothing')}
          </p>
          {next && next.options.length > 0 && (
            <p className="text-sm text-text-muted">{next.options.join(' · ')}</p>
          )}
        </div>
        <div className="grid gap-3 rounded-xl bg-bg p-5 shadow-card">
          <h2 className="text-sm font-semibold text-text-muted">{t('call.soFar')}</h2>
          <p className="text-sm">{t('call.counts', { confirmed, unclear, missing })}</p>
          <ul className="grid gap-1.5 text-sm" aria-label={t('call.topics')}>
            {topics.map((topic) => (
              <TopicRow key={topic.slotId} topic={topic} />
            ))}
          </ul>
          <p className="text-xs text-text-subtle">
            {full ? t('call.aiUpdated', { count: full.count }) : t('call.aiSoon')}
          </p>
        </div>
      </aside>

      {/* Phones: End call stays in reach. */}
      <div className="glass fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 border-t border-text/8 px-(--margin) py-3 lg:hidden">
        <Button
          size="lg"
          variant="danger"
          className="w-full"
          leading={
            step === 'ending' ? <Spinner className="size-4" /> : <PhoneOff className="size-4" />
          }
          disabled={step === 'ending'}
          onClick={() => void end()}
        >
          {step === 'ending' ? t('call.ending') : t('call.end')}
        </Button>
      </div>
    </section>
  );
}

/** The best state each topic reached in either the instant or the AI reading. */
function mergeTopics(quick: Analysis | null, full: Analysis | undefined): CallTopic[] {
  const base = quick ? callTopics(quick) : [];
  const ai = full ? callTopics(full) : [];
  const byId = new Map(base.map((t) => [t.slotId, t]));
  for (const topic of ai) {
    const mine = byId.get(topic.slotId);
    if (!mine || BEST[topic.state] > BEST[mine.state]) byId.set(topic.slotId, topic);
  }
  return [...byId.values()];
}

function TopicRow({ topic }: { topic: CallTopic }) {
  const { t } = useTranslation();
  const icon =
    topic.state === 'covered' ? (
      <Check className="text-confirmed" />
    ) : topic.state === 'mentioned' ? (
      <CircleDot className="text-unclear" />
    ) : (
      <Circle className="text-text-subtle" />
    );
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden="true" className="inline-flex [&>svg]:size-4">
        {icon}
      </span>
      <span className={cx(topic.state === 'open' && 'text-text-muted')}>{topic.label}</span>
      <span className="sr-only">: {t(`call.topic.${topic.state}`)}</span>
    </li>
  );
}

const MARK: Record<string, string> = {
  confirmed: 'underline decoration-confirmed decoration-2 underline-offset-4',
  unclear: 'underline decoration-wavy decoration-unclear underline-offset-4',
  risk: 'underline decoration-dotted decoration-missing decoration-2 underline-offset-4',
  detail: 'underline decoration-accent decoration-2 underline-offset-4',
};

/** The transcript so far, underlined like the original request; tapping a line marks it as yours. */
function Transcript({
  lines,
  analysis,
  onToggle,
}: {
  lines: CallLine[];
  analysis: Analysis | null;
  onToggle: (id: string) => void;
}) {
  const { t } = useTranslation();
  const end = useRef<HTMLLIElement>(null);
  // Braces matter: Chrome's scrollIntoView now returns a promise, and an effect may only return a cleanup.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [lines.length]);
  const marks = analysis ? marksFor(analysis) : [];
  const u = (text: string) => unmask(text, analysis?.input.maskMap);
  return (
    <ol className="grid max-h-[60dvh] gap-2 overflow-y-auto">
      {lines.map((line, i) => {
        const message = analysis?.input.messages?.[i];
        const mine = line.role === 'freelancer';
        return (
          <li key={line.id} ref={i === lines.length - 1 ? end : undefined}>
            <button
              type="button"
              onClick={() => onToggle(line.id)}
              aria-label={t(mine ? 'call.lineYours' : 'call.lineClient', {
                time: formatClock(line.startMs),
                text: line.text,
              })}
              className={cx(
                'grid w-full gap-0.5 rounded-md px-3 py-2 text-left',
                mine ? 'bg-surface-2 text-text-muted' : 'bg-surface',
              )}
            >
              <span className="text-xs text-text-subtle">
                {t(mine ? 'call.you' : 'call.client')} · {formatClock(line.startMs)}
              </span>
              <span className="font-display text-quote">
                {message?.span
                  ? markRuns(message.text, marks, message.span.start).map((run) => (
                      <span key={run.start} className={run.mark ? MARK[run.mark.kind] : undefined}>
                        {u(run.text)}
                      </span>
                    ))
                  : line.text}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
