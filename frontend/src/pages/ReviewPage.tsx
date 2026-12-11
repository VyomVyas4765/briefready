import type { Analysis, AnalyzeStage, Span } from '@briefready/shared';
import {
  compileLexicon,
  coreMissing,
  decisionMaps,
  emptyAids,
  instantScan,
  messageAt,
} from '@briefready/shared';
import { ArrowRight, Maximize2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import {
  ClientAnswersList,
  RepliesBanner,
  ReviewAnswersDialog,
} from '../components/brief/ClientReplies';
import { ReadinessGauge } from '../components/brief/ReadinessGauge';
import { MediaPanel, showMoment } from '../components/media/MediaPanel';
import { PageTitle } from '../components/PageTitle';
import { QuillWriter } from '../components/progress/QuillWriter';
import type { StageItem } from '../components/progress/StageProgress';
import { StageProgress } from '../components/progress/StageProgress';
import { AidsPanel, GapPanel } from '../components/review/Aids';
import { Notices } from '../components/review/Notices';
import { MarkLegend, MaskedNote, OriginalRequest } from '../components/review/OriginalRequest';
import { MissingCard, PointCard } from '../components/review/PointCards';
import { QuestionsPanel } from '../components/review/QuestionsPanel';
import { SelectionToolbar } from '../components/review/SelectionToolbar';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Select';
import { Sheet } from '../components/ui/Sheet';
import { EmptyState, ErrorState, SkeletonCard } from '../components/ui/States';
import { Tabs, TabPanel } from '../components/ui/Tabs';
import { toast } from '../components/ui/Toaster';
import { cx } from '../lib/cx';
import { marksFor, unmasker } from '../lib/display';
import { clientAnswers, useLinkAnswers } from '../lib/replies';
import { clientWords, selectedSpan } from '../lib/selection';
import { useIsPhone } from '../lib/useOnline';
import type { Run } from '../state/briefStore';
import { useBriefStore } from '../state/briefStore';
import '../i18n/extra';

type Pile = 'confirmed' | 'unclear' | 'missing';
const PILES: Pile[] = ['confirmed', 'unclear', 'missing'];
/** On a phone the review aids get a fourth tab; on wider screens they sit below the piles. */
type View = Pile | 'aids';

/** The five stages the user sees, from the server's stage events (docs/01 F03). */
function stageItems(stages: Run['stages'], t: (key: string) => string): StageItem[] {
  const s = (name: AnalyzeStage) => stages[name];
  const state = (active: boolean, done: boolean, skipped = false): StageItem['status'] =>
    skipped ? 'skipped' : done ? 'done' : active ? 'active' : 'pending';
  return [
    {
      id: 'read',
      label: t('stages.read'),
      status: state(true, s('extract') === 'done' || s('extract') === 'failed'),
    },
    {
      id: 'quotes',
      label: t('stages.quotes'),
      status: state(s('verify') === 'started', s('verify') === 'done', s('extract') === 'failed'),
    },
    {
      id: 'readers',
      label: t('stages.readers'),
      status: state(
        s('readers') === 'started',
        s('cluster') === 'done' || s('readers') === 'done',
        s('readers') === 'failed',
      ),
    },
    {
      id: 'missing',
      label: t('stages.missing'),
      status: state(s('derive') === 'started', s('derive') === 'done'),
    },
    {
      id: 'questions',
      label: t('stages.questions'),
      status: state(s('derive') === 'started', s('derive') === 'done'),
    },
  ];
}

let lexicon: ReturnType<typeof compileLexicon> | undefined;

/** A read-only Analysis built from what has streamed in so far, so the same components can show it. */
function liveView(run: Run, id: string): Analysis | null {
  const request = run.request;
  if (!request) return null;
  const now = new Date().toISOString();
  return {
    id,
    createdAt: now,
    updatedAt: now,
    engineVersion: '',
    engineMode: 'full',
    mode: request.mode,
    title: '',
    input: request.input,
    projectTypes: run.live.projectTypes ?? [],
    isProjectRequest: true,
    injectionDetected: false,
    highlights:
      run.live.highlights ?? instantScan(request.input.masked, (lexicon ??= compileLexicon())),
    points: run.live.points ?? [],
    missing: run.live.missing ?? [],
    questions: run.live.questions ?? [],
    aids: emptyAids(),
    materials: [],
    readiness: run.live.readiness ?? { score: null, band: 'not_applicable', drivers: [] },
    checklist: [],
    notices: [],
  };
}

/** Step 2 (docs/04 §5.3): the three piles, the client's words, and the questions to ask. */
export function ReviewPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const phone = useIsPhone();
  const analysis = useBriefStore((s) => (s.analysis?.id === id ? s.analysis : null));
  const run = useBriefStore((s) => s.run);
  const [notFound, setNotFound] = useState(false);
  const [pile, setPile] = useState<View>('confirmed');
  const [selection, setSelection] = useState<{ span: Span; rect: DOMRect } | null>(null);
  /** "Pick a different quote": the edited point waiting for the user to select supporting words. */
  const [picking, setPicking] = useState<{ pointId: string; statement: string } | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [pulse, setPulse] = useState<Span | null>(null);
  const [pulsePoint, setPulsePoint] = useState<string | null>(null);
  const [pulseQuestion, setPulseQuestion] = useState<string | null>(null);
  const [fullOpen, setFullOpen] = useState(false);
  const originalRef = useRef<HTMLDivElement>(null);
  // The client's answers through this brief's share links.
  const links = useLinkAnswers(id, Boolean(analysis));
  const [reviewOpen, setReviewOpen] = useState(false);
  const [pulseReply, setPulseReply] = useState<string | null>(null);

  const streaming = !analysis && run.state === 'streaming';
  const view = analysis ?? (streaming ? liveView(run, id) : null);

  useEffect(() => {
    if (
      useBriefStore.getState().analysis?.id === id ||
      useBriefStore.getState().run.state === 'streaming'
    )
      return;
    let alive = true;
    void useBriefStore
      .getState()
      .open(id)
      .then((ok) => alive && setNotFound(!ok));
    return () => {
      alive = false;
    };
  }, [id]);

  // 1, 2, 3 switch piles (docs/04 §6), unless the user is typing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        target?.closest('input, textarea, select, [contenteditable]')
      )
        return;
      const index = ['1', '2', '3'].indexOf(event.key);
      if (index >= 0) setPile(PILES[index]!);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Words selected in the original request (desktop card or the phone's full-text sheet) get a toolbar.
  useEffect(() => {
    let timer = 0;
    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const roots = [originalRef.current, sheetRef.current].filter(Boolean) as HTMLElement[];
        let found: { span: Span; rect: DOMRect } | null = null;
        for (const root of roots) found ??= selectedSpan(root);
        setSelection(found);
      }, 180);
    };
    document.addEventListener('selectionchange', onChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('selectionchange', onChange);
    };
  }, []);

  const counts = useMemo(() => {
    const points = view?.points ?? [];
    return {
      // Assumptions are the user's, not the client's: they never count as confirmed (engine spec).
      confirmed: points.filter((p) => p.status === 'confirmed').length,
      unclear: points.filter((p) => p.status === 'unclear').length,
      // Core decisions only, like the brief and every export (extras are listed under "Also worth asking").
      missing: view ? coreMissing(view).length : 0,
    };
  }, [view]);

  // One polite summary as results stream in (not every item); the live region speaks when it changes.
  const announce = view?.points.length ? t('review.announce', counts) : '';

  if (notFound && !view) {
    return (
      <ErrorState
        title={t('review.notFoundTitle')}
        actions={
          <Button asChild>
            <Link to="/app">{t('nav.newBrief')}</Link>
          </Button>
        }
      >
        {t('review.notFoundBody')}
      </ErrorState>
    );
  }
  if (!view)
    return (
      <div className="grid gap-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );

  const u = unmasker(view);
  const marks = marksFor(view);
  const store = useBriefStore.getState();
  const answers = clientAnswers(view, links);

  const rerun = (forceRequest = false) => {
    const request = run.request ?? { input: view.input, mode: view.mode };
    const next = store.analyse({ ...request, ...(forceRequest ? { forceRequest: true } : {}) });
    navigate(`/app/review/${next}`, { replace: true });
  };
  const locate = (span: Span) => {
    // From a voice note or screenshots: play that moment, or outline that bubble, too.
    const message = messageAt(view.input, span);
    if (message) showMoment(message);
    setPulse({ ...span });
    if (phone) setFullOpen(true);
    else
      originalRef.current
        ?.querySelector(`[data-span="${span.start}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    window.setTimeout(() => setPulse(null), 1400);
  };
  /** A quote from the client's answer: show that answer under the original request. */
  const locateReply = (replyId: string) => {
    setPulseReply(replyId);
    if (phone) setFullOpen(true);
    else
      originalRef.current
        ?.querySelector(`[data-reply="${CSS.escape(replyId)}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    window.setTimeout(() => setPulseReply(null), 1400);
  };
  const focusPoint = (pointId: string) => {
    const point = view.points.find((p) => p.id === pointId);
    if (!point) return;
    setPile(point.status === 'unclear' ? 'unclear' : 'confirmed');
    setFullOpen(false);
    setPulsePoint(pointId);
    window.setTimeout(() => {
      const el = document.getElementById(`point-${pointId}`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.focus({ preventScroll: true });
    }, 60);
    window.setTimeout(() => setPulsePoint(null), 1400);
  };
  const focusQuestion = (questionId: string) => {
    setPulseQuestion(questionId);
    document
      .getElementById(`question-${questionId}`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    window.setTimeout(() => setPulseQuestion(null), 1400);
  };

  const clearSelection = () => {
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  };
  /** The words as the client's, or a toast saying why they can't be. */
  const pickedWords = () => {
    if (!selection) return null;
    const words = clientWords(view.input, selection.span);
    if ('problem' in words) {
      toast(t(`select.problem.${words.problem}`));
      return null;
    }
    return words;
  };
  const showNewPoint = (pointId: string, status: 'confirmed' | 'unclear') => {
    setPile(status);
    setFullOpen(false);
    setPulsePoint(pointId);
    window.setTimeout(() => {
      document
        .getElementById(`point-${pointId}`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 80);
    window.setTimeout(() => setPulsePoint(null), 1400);
  };
  const addFromSelection = (status: 'confirmed' | 'unclear') => {
    const words = pickedWords();
    if (!words) return;
    const pointId = store.addPointFromWords(
      words,
      status,
      status === 'confirmed' ? words.text : t('select.unclearStatement'),
    );
    clearSelection();
    toast(t(status === 'confirmed' ? 'select.addedConfirmed' : 'select.addedUnclear'), {
      action: { label: t('ui.undo'), onClick: () => store.deletePoint(pointId) },
      duration: 6000,
    });
    showNewPoint(pointId, status);
  };
  const useSelectionAsQuote = () => {
    if (!picking) return;
    const words = pickedWords();
    if (!words) return;
    const problems = store.requote(picking.pointId, words, picking.statement);
    if (problems.length) {
      const tokens = problems.filter((p) => p.token).map((p) => `“${p.token}”`);
      toast(t('select.stillUnsupported', { tokens: tokens.join(', ') }));
      return;
    }
    clearSelection();
    setPicking(null);
    toast(t('select.quoteUpdated'));
    showNewPoint(picking.pointId, 'confirmed');
  };
  const startPicking = (pointId: string, statement: string) => {
    setPicking({ pointId, statement });
    if (phone) setFullOpen(true);
    else originalRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  // ── Not a project request ────────────────────────────────────────────────
  if (analysis && !analysis.isProjectRequest) {
    return (
      <>
        <PageTitle title={t('review.notRequestTitle')} />
        <EmptyState
          level={1}
          art={<span className="font-hand text-hand">{t('review.notRequestArt')}</span>}
          title={t('review.notRequestTitle')}
          actions={
            <>
              <Button onClick={() => rerun(true)}>{t('review.analyseAnyway')}</Button>
              <Button variant="secondary" onClick={() => navigate('/app')}>
                {t('review.editText')}
              </Button>
            </>
          }
        >
          {t('review.notRequestBody')}
        </EmptyState>
      </>
    );
  }

  const title = streaming ? t('review.analysing') : u(view.title);
  const typeId = view.projectTypes[0]?.id ?? 'other';
  // Your assumptions sit in the Confirmed pile, after the client's confirmed points.
  const points = (status: Pile) =>
    status === 'confirmed'
      ? [
          ...view.points.filter((p) => p.status === 'confirmed'),
          ...view.points.filter((p) => p.status === 'assumption'),
        ]
      : view.points.filter((p) => p.status === status);
  const stages = stageItems(run.stages, t);
  const activeStage = stages.find((s) => s.status === 'active') ?? stages[0]!;

  const pileBody = (which: Pile) => {
    if (streaming && (which === 'missing' ? !run.live.missing : !run.live.points)) {
      return (
        <div className="grid gap-3" aria-hidden="true">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      );
    }
    if (which === 'missing') {
      const core = coreMissing(view);
      const extra = view.missing.filter((m) => m.tier === 'extra');
      if (!view.missing.length)
        return (
          <p className="rounded-lg bg-bg p-5 text-text-muted shadow-card">
            {t('review.noneMissing')}
          </p>
        );
      return (
        <div className="grid gap-3">
          {core.map((item) => (
            <MissingCard key={item.id} item={item} analysis={view} u={u} />
          ))}
          {extra.length > 0 && (
            <h3 className="mt-3 text-sm font-medium text-text-muted">
              {t('review.alsoWorthAsking')}
            </h3>
          )}
          {extra.map((item) => (
            <MissingCard key={item.id} item={item} analysis={view} u={u} />
          ))}
        </div>
      );
    }
    const list = points(which);
    if (!list.length) {
      return (
        <p className="rounded-lg bg-bg p-5 text-text-muted shadow-card">
          {t(which === 'confirmed' ? 'review.noneConfirmed' : 'review.noneUnclear')}
        </p>
      );
    }
    return (
      <div className="grid gap-3">
        {list.map((point) => (
          <PointCard
            key={point.id}
            point={point}
            analysis={view}
            u={u}
            onLocate={locate}
            onLocateReply={locateReply}
            onQuestion={focusQuestion}
            onPickQuote={startPicking}
            pulse={pulsePoint === point.id}
          />
        ))}
      </div>
    );
  };

  const clientMode = view.mode === 'client';
  // Client mode's full words are long; on a phone's tab bar they'd wrap to three lines, so tabs use short ones
  // there (the cards keep the full wording).
  const pileLabel = (p: Pile) =>
    t(clientMode ? (phone ? `status.clientShort.${p}` : `status.client.${p}`) : `status.${p}`);

  return (
    <div className="grid gap-6">
      <PageTitle title={streaming ? t('review.analysing') : t('pages.review.title')} />
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {/* Header: title, type, readiness, counts; or the quill while the analysis runs. */}
      <header className="grid gap-4">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="grid min-w-0 gap-3">
            <h1 className="font-display-tight text-2xl md:text-3xl">{title}</h1>
            {!streaming && (
              <div className="flex flex-wrap items-center gap-2.5 text-sm text-text-muted">
                <Select
                  label={t('review.projectType')}
                  inlineLabel
                  value={typeId}
                  onChange={(e) =>
                    store.setProjectType(e.target.value as Analysis['projectTypes'][number]['id'])
                  }
                  options={decisionMaps.projectTypes.map((p) => ({ value: p.id, label: p.label }))}
                />
                <span>{t('review.counts', counts)}</span>
                {view.engineMode === 'rules' && !view.isSample && (
                  <span className="inline-flex items-center rounded-full bg-unclear-bg px-2.5 py-0.5 text-xs font-semibold text-unclear">
                    {t('review.quickMode')}
                  </span>
                )}
              </div>
            )}
          </div>
          {streaming ? (
            <div className="flex flex-wrap items-start gap-x-10 gap-y-3">
              <StageProgress stages={stages} />
              <div className="grid justify-items-start gap-1">
                <QuillWriter label={activeStage.label} />
                <button
                  type="button"
                  onClick={() => {
                    store.cancel();
                    navigate('/app');
                  }}
                  className="min-h-11 text-sm font-medium text-text-muted underline-offset-4 hover:text-text hover:underline"
                >
                  {t('ui.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <ReadinessGauge readiness={view.readiness} compact />
          )}
        </div>
        {!streaming && (
          <Notices
            notices={view.notices}
            onRetry={() => rerun()}
            onRunLive={view.isSample ? () => rerun() : undefined}
            {...(run.state === 'streaming' && run.quick
              ? { waiting: run.fallbackReason === 'waking' ? 'waking' : 'slow' }
              : {})}
            {...(run.upgrade ? { onUpgrade: () => useBriefStore.getState().applyUpgrade() } : {})}
          />
        )}
        {analysis && (
          <RepliesBanner
            analysis={analysis}
            answers={answers}
            onReview={() => setReviewOpen(true)}
          />
        )}
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-8">
        {/* The client's words */}
        <aside aria-labelledby="original-title" className="lg:sticky lg:top-24 lg:self-start">
          <div
            ref={originalRef}
            className={cx(
              'grid gap-4 rounded-lg bg-bg p-5 shadow-card transition-shadow md:p-6 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto',
              picking && !phone && 'shadow-focus',
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="original-title" className="text-sm font-semibold text-text-muted">
                {t(clientMode ? 'review.originalClient' : 'review.original')}
              </h2>
              <button
                type="button"
                onClick={() => setFullOpen(true)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-sm font-medium text-accent lg:hidden"
              >
                <Maximize2 aria-hidden="true" className="size-4" /> {t('review.viewFull')}
              </button>
            </div>
            {picking && !phone && (
              <PickPrompt statement={u(picking.statement)} onCancel={() => setPicking(null)} />
            )}
            {!phone && <MediaPanel analysis={view} />}
            <OriginalRequest
              input={view.input}
              marks={marks}
              onPoint={focusPoint}
              pulse={pulse}
              clamp={phone}
            />
            {!phone && <ClientAnswersList analysis={view} u={u} pulse={pulseReply} />}
            <MarkLegend />
            {!phone && <MaskedNote input={view.input} />}
          </div>
        </aside>

        {/* The piles and the questions */}
        <div data-tour="piles" className="grid min-w-0 content-start gap-6">
          <Tabs<View>
            label={t('review.piles')}
            value={!phone && pile === 'aids' ? 'confirmed' : pile}
            onChange={setPile}
            fill={phone}
            tabs={[
              ...PILES.map((p) => ({
                value: p,
                label: pileLabel(p),
                count: streaming && !run.live.points ? undefined : counts[p],
              })),
              ...(phone && !streaming ? [{ value: 'aids' as const, label: t('aids.tab') }] : []),
            ]}
          >
            {PILES.map((p) => (
              <TabPanel key={p} value={p} className="pt-4">
                {pileBody(p)}
              </TabPanel>
            ))}
            {phone && !streaming && (
              <TabPanel value="aids" className="grid gap-4 pt-4">
                <GapPanel analysis={view} u={u} onPoint={focusPoint} open />
                <AidsPanel
                  analysis={view}
                  u={u}
                  onLocate={locate}
                  onQuestion={focusQuestion}
                  open
                />
              </TabPanel>
            )}
          </Tabs>
          {!phone && !streaming && <GapPanel analysis={view} u={u} onPoint={focusPoint} />}
          {!streaming || run.live.questions ? (
            <QuestionsPanel analysis={view} u={u} highlight={pulseQuestion} />
          ) : (
            <SkeletonCard />
          )}
          {!phone && !streaming && (
            <AidsPanel analysis={view} u={u} onLocate={locate} onQuestion={focusQuestion} />
          )}
          {!streaming && (
            <div className="sticky bottom-4 z-10 hidden justify-end md:flex">
              <Button
                size="lg"
                onClick={() => navigate(`/app/brief/${id}`)}
                trailing={<ArrowRight className="size-5" />}
              >
                {t(clientMode ? 'review.improve' : 'review.buildBrief')}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Phone: the sticky action bar replaces the tab bar on this screen. */}
      {!streaming && (
        <div className="glass fixed inset-x-0 bottom-0 z-40 border-t border-text/8 px-(--margin) pt-3 pb-safe md:hidden">
          <Button
            size="lg"
            className="w-full"
            onClick={() => navigate(`/app/brief/${id}`)}
            trailing={<ArrowRight className="size-5" />}
          >
            {t(clientMode ? 'review.improve' : 'review.buildBrief')}
          </Button>
        </div>
      )}

      {selection && !streaming && (
        <SelectionToolbar
          rect={selection.rect}
          picking={Boolean(picking)}
          onAdd={addFromSelection}
          onUse={useSelectionAsQuote}
          onClose={clearSelection}
        />
      )}

      <Sheet open={fullOpen} onOpenChange={setFullOpen} title={t('review.original')} height="tall">
        <div ref={sheetRef} className="grid gap-4 pb-6">
          {picking && (
            <PickPrompt statement={u(picking.statement)} onCancel={() => setPicking(null)} />
          )}
          <MediaPanel analysis={view} />
          <OriginalRequest input={view.input} marks={marks} onPoint={focusPoint} pulse={pulse} />
          <ClientAnswersList analysis={view} u={u} pulse={pulseReply} />
          <MarkLegend />
          <MaskedNote input={view.input} />
        </div>
      </Sheet>
      {analysis && (
        <ReviewAnswersDialog
          analysis={analysis}
          pending={answers.pending}
          open={reviewOpen && answers.pending.length > 0}
          onOpenChange={setReviewOpen}
          u={u}
        />
      )}
    </div>
  );
}

/** Shown on the original request while "Pick a different quote" waits for the user's selection. */
function PickPrompt({ statement, onCancel }: { statement: string; onCancel: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="status" className="grid gap-2 rounded-md bg-accent-soft p-3.5 text-sm">
      <p className="font-medium">{t('select.pickPrompt')}</p>
      <p className="text-text-muted">“{statement}”</p>
      <button
        type="button"
        onClick={onCancel}
        className="min-h-9 justify-self-start font-medium text-accent hover:underline"
      >
        {t('ui.cancel')}
      </button>
    </div>
  );
}
