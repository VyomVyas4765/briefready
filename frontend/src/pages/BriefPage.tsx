import type { Analysis, BriefDoc, BriefSection } from '@briefready/shared';
import {
  composeBrief,
  composeClientBrief,
  composeSummary,
  coreMissing,
  defaultNextStep,
  sectionHeading,
  toMarkdown,
  toPlainText,
  toWhatsApp,
} from '@briefready/shared';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileDown,
  Gauge,
  MoreHorizontal,
  NotebookPen,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { ReplyCheck, SitemapCard } from '../components/brief/BriefTools';
import { ScopeGuard } from '../components/brief/ScopeGuard';
import {
  ChangesList,
  ClientAnswersList,
  RepliesBanner,
  ReviewAnswersDialog,
} from '../components/brief/ClientReplies';
import { ReadinessGauge } from '../components/brief/ReadinessGauge';
import { StatusBadge, StatusGlyph } from '../components/brief/StatusBadge';
import { DocHeader, DocSection } from '../components/brief/BriefDocument';
import {
  BriefTabs,
  SectionHeading,
  type BriefBlock,
  type BriefGroup,
} from '../components/brief/BriefLayout';
import { PageTitle } from '../components/PageTitle';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { PointCard } from '../components/review/PointCards';
import { copyText } from '../components/review/QuestionsPanel';
import { Button } from '../components/ui/Button';
import { useAutoGrow } from '../components/ui/Field';
import { IconButton } from '../components/ui/IconButton';
import { DropdownMenu } from '../components/ui/Overlays';
import { Sheet } from '../components/ui/Sheet';
import { ErrorState, SkeletonCard } from '../components/ui/States';
import { toast } from '../components/ui/Toaster';
import { Checkbox } from '../components/ui/Toggles';
import { cx } from '../lib/cx';
import { unmasker } from '../lib/display';
import { clientAnswers, useLinkAnswers } from '../lib/replies';
import { useBriefStore } from '../state/briefStore';
import { composeProfile, useSettings } from '../state/settings';
import { LANGUAGE_NAMES } from '../shells/LanguageSwitch';
import { useLanguageReady } from '../i18n';
import { ImproveRequest } from './ImproveRequest';
import '../i18n/extra';

const UNDO_MS = 6000;
type Format = 'text' | 'whatsapp' | 'markdown';

type Audience = 'client' | 'internal';

/**
 * The brief as text, with the user's name and "include the original request" preference (Settings), and
 * contact details put back on this device. The client version unless the user asked for their own notes.
 */
function exportBrief(analysis: Analysis, format: Format, audience: Audience = 'client'): string {
  const { profile, includeOriginal, clientLanguage } = useSettings.getState();
  const compose = audience === 'client' ? composeClientBrief : composeBrief;
  const doc = compose(analysis, {
    unmask: true,
    includeOriginal,
    profile: composeProfile(profile),
    locale: clientLanguage,
  });
  return format === 'whatsapp'
    ? toWhatsApp(doc)
    : format === 'markdown'
      ? toMarkdown(doc)
      : toPlainText(doc);
}

function download(analysis: Analysis) {
  const slug =
    analysis.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'brief';
  // The user's local date (toISOString would give UTC, a day off around midnight).
  const now = new Date();
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
  const blob = new Blob([exportBrief(analysis, 'markdown')], {
    type: 'text/markdown;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), {
    href: url,
    download: `briefready-${slug}-${date}.md`,
  });
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// The share dialog (and the schema library it validates replies with) loads when first opened.
const ShareDialog = lazy(async () => ({
  default: (await import('../components/brief/ShareDialog')).ShareDialog,
}));

/** Step 3 (docs/04 §5.4): the editable brief, with copy and export. */
export function BriefPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const analysis = useBriefStore((s) => (s.analysis?.id === id ? s.analysis : null));
  const saveState = useBriefStore((s) => s.saveState);
  const [notFound, setNotFound] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [shareOpen, setShareOpenState] = useState(false);
  const [shareUsed, setShareUsed] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const setShareOpen = (open: boolean) => {
    if (open) setShareUsed(true);
    setShareOpenState(open);
  };
  const profile = useSettings((s) => s.profile);
  const copyFormat = useSettings((s) => s.copyFormat);
  const includeOriginal = useSettings((s) => s.includeOriginal);
  const clientLanguage = useSettings((s) => s.clientLanguage);
  // A Hindi client copy shows its labels in Hindi too: their strings load on first use.
  const clientLabelsReady = useLanguageReady(clientLanguage);
  // Answers the client sent through this brief's share links (checked on open, on focus, every 30 s).
  const links = useLinkAnswers(id);
  const [reviewOpen, setReviewOpen] = useState(false);
  // The working brief (editable) or exactly what the client receives.
  const [view, setView] = useState<'edit' | 'client'>('edit');
  // ?tab= keeps the open tab, so a reload or Back returns to it.
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'overview';
  const setParam = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === null) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );

  useEffect(() => {
    if (useBriefStore.getState().analysis?.id === id) return;
    let alive = true;
    void useBriefStore
      .getState()
      .open(id)
      .then((ok) => alive && setNotFound(!ok));
    return () => {
      alive = false;
    };
  }, [id]);

  // Ctrl/⌘ + Shift + C copies the brief (docs/04 §6).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'c') {
        const current = useBriefStore.getState().analysis;
        if (!current) return;
        event.preventDefault();
        void copyText(
          exportBrief(current, useSettings.getState().copyFormat),
          t('ui.copied'),
          t('ui.copyFailed'),
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [t]);

  const clientDoc = useMemo<BriefDoc | null>(
    () =>
      analysis
        ? composeClientBrief(analysis, {
            unmask: true,
            includeOriginal,
            profile: composeProfile(profile),
            locale: clientLanguage,
          })
        : null,
    [analysis, profile, includeOriginal, clientLanguage],
  );
  const doc = useMemo<BriefDoc | null>(
    () =>
      analysis ? composeBrief(analysis, { unmask: true, profile: composeProfile(profile) }) : null,
    [analysis, profile],
  );

  if (notFound && !analysis) {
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
  if (!analysis || !doc)
    return (
      <div className="grid gap-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );

  // Client mode: step 3 is "Improve my request", not a freelancer's brief (docs/04 §5.4).
  if (analysis.mode === 'client') return <ImproveRequest analysis={analysis} />;

  const u = unmasker(analysis);
  const answers = clientAnswers(analysis, links);
  // Every section keeps its heading, even before it has content (an empty heading helps no one).
  const heading = (sectionId: BriefSection['id']) => sectionHeading(analysis.mode, sectionId);
  // The PDF renderer is large: it loads the first time Export PDF is used (docs/01 F20).
  const exportAsPdf = async (audience: Audience = 'client') => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      const { exportPdf } = await import('../pdf/exportPdf');
      const made = await exportPdf(analysis, audience);
      if (made.status === 'downloaded') toast(t('brief.pdfReady'));
      if (made.status === 'ready') {
        toast(t('brief.pdfMade'), {
          duration: 20_000,
          action: {
            label: t('brief.pdfShare'),
            onClick: () => void made.handOver(),
          },
        });
      }
    } catch (error) {
      console.error('PDF export failed', error);
      toast(t('brief.pdfFailed'));
    } finally {
      setPdfBusy(false);
    }
  };
  const copy = (format: Format, audience: Audience = 'client') =>
    copyText(exportBrief(analysis, format, audience), t('ui.copied'), t('ui.copyFailed'));
  const scrollToQuestion = (questionId: string) => {
    setToolsOpen(false);
    // The question may be on another tab, or only in the editable brief: show it first.
    setView('edit');
    setParam('tab', 'questions');
    window.setTimeout(
      () =>
        document
          .getElementById(`bq-${questionId}`)
          ?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
      60,
    );
  };

  // The main Copy uses the format chosen in Settings; the menu offers the other two and the download.
  const formatLabel: Record<Format, string> = {
    text: t('brief.copyPlain'),
    whatsapp: t('brief.copyWhatsApp'),
    markdown: t('brief.copyMarkdown'),
  };
  // Export PDF always asks which copy: the one to send, or the freelancer's own (never a silent default).
  const pdfMenu = [
    {
      label: t('brief.pdfClient'),
      hint: t('brief.pdfClientHint'),
      icon: <FileDown />,
      onSelect: () => void exportAsPdf('client'),
    },
    {
      label: t('brief.pdfMine'),
      hint: t('brief.pdfMineHint'),
      icon: <NotebookPen />,
      onSelect: () => void exportAsPdf('internal'),
    },
  ];
  const copyMenu = [
    ...(['text', 'whatsapp', 'markdown'] as const)
      .filter((format) => format !== copyFormat)
      .map((format) => ({ label: formatLabel[format], onSelect: () => copy(format) })),
    ...pdfMenu,
    { label: t('brief.downloadMd'), icon: <Download />, onSelect: () => download(analysis) },
    // The full analysis, for the freelancer's own records: never the default.
    {
      label: t('brief.copyNotes'),
      icon: <NotebookPen />,
      onSelect: () => copy(copyFormat, 'internal'),
    },
  ];

  const confirmedPoints = pointsWith(analysis, 'confirmed');
  const unclearPoints = pointsWith(analysis, 'unclear');
  const assumptionPoints = pointsWith(analysis, 'assumption');
  const missingCore = coreMissing(analysis);
  const visibleQuestions = analysis.questions.filter((q) => q.visible).length;
  const goTo = (group: string) => setParam('tab', group);

  const editHeader = (
    <header className="grid gap-4">
      <EditableTitle
        value={u(analysis.title)}
        onCommit={(v) => useBriefStore.getState().setTitle(v)}
      />
      <p className="flex flex-wrap items-center gap-2.5 text-sm text-text-muted">
        <BandBadge band={analysis.readiness.band} label={doc.statusLine.split(' · ')[0] ?? ''} />
        <span>{doc.statusLine.split(' · ').slice(1).join(' · ')}</span>
      </p>
      <p className="text-sm text-text-muted">
        {doc.preparedBy ? (
          <span>{doc.preparedBy}</span>
        ) : (
          <Link to="/app/settings" className="font-medium text-accent hover:underline">
            {t('brief.addName')}
          </Link>
        )}{' '}
        · {doc.date}
      </p>
    </header>
  );

  // The editable brief as sections, grouped for the tabs (and listed in order for the outline).
  const editBlocks: BriefBlock[] = [
    {
      id: 'summary',
      title: heading('summary'),
      group: 'overview',
      node: (
        <Section title={heading('summary')}>
          <EditableParagraph
            value={analysis.summaryOverride ?? composeSummary(analysis, u)}
            edited={analysis.summaryOverride !== undefined}
            onCommit={(v) => useBriefStore.getState().setSummary(v)}
            onReset={() => useBriefStore.getState().setSummary(undefined)}
            label={heading('summary')}
          />
        </Section>
      ),
    },
    {
      id: 'original',
      title: heading('original'),
      group: 'overview',
      node: (
        <OriginalSection
          title={heading('original')}
          text={analysis.input.raw ?? analysis.input.masked}
        >
          <ClientAnswersList analysis={analysis} u={u} />
        </OriginalSection>
      ),
    },
    {
      id: 'glance',
      title: t('brief.atAGlance'),
      group: 'overview',
      node: (
        <Section title={t('brief.atAGlance')}>
          <div className="grid gap-2 sm:grid-cols-3">
            <GlanceButton onClick={() => goTo('requirements')}>
              {t('brief.glanceRequirements', {
                confirmed: confirmedPoints.length,
                unclear: unclearPoints.length,
                missing: missingCore.length,
              })}
            </GlanceButton>
            <GlanceButton onClick={() => goTo('scope')}>
              {t('brief.glanceScope', { count: analysis.checklist.length })}
            </GlanceButton>
            <GlanceButton onClick={() => goTo('questions')}>
              {t('brief.glanceQuestions', { count: visibleQuestions })}
            </GlanceButton>
          </div>
        </Section>
      ),
    },
    {
      id: 'confirmed',
      title: heading('confirmed'),
      count: confirmedPoints.length,
      group: 'requirements',
      node: (
        <Section
          title={heading('confirmed')}
          empty={!confirmedPoints.length && t('brief.noneConfirmed')}
        >
          <Limited>
            {confirmedPoints.map((p) => (
              <PointCard key={p.id} point={p} analysis={analysis} u={u} compact dense />
            ))}
          </Limited>
        </Section>
      ),
    },
    {
      id: 'unclear',
      title: heading('unclear'),
      count: unclearPoints.length,
      group: 'requirements',
      node: (
        <Section title={heading('unclear')} empty={!unclearPoints.length && t('brief.noneUnclear')}>
          {unclearPoints.map((p) => (
            <PointCard key={p.id} point={p} analysis={analysis} u={u} compact dense />
          ))}
        </Section>
      ),
    },
    {
      id: 'missing',
      title: heading('missing'),
      count: missingCore.length,
      group: 'requirements',
      node: (
        <Section title={heading('missing')} empty={!missingCore.length && t('brief.noneMissing')}>
          <div className="grid gap-2 md:grid-cols-2">
            <Limited limit={8} buttonClassName="md:col-span-2">
              {missingCore.map((m) => (
                <div
                  key={m.id}
                  className="grid content-start gap-0.5 rounded-md bg-surface/60 px-4 py-2.5"
                >
                  <span className="flex items-center gap-2">
                    <StatusGlyph status="missing" className="text-missing" />
                    <span className="font-medium">{m.label}</span>
                  </span>
                  <span className="text-sm text-text-muted">{m.why}</span>
                </div>
              ))}
            </Limited>
          </div>
        </Section>
      ),
    },
    {
      id: 'scopeGuard',
      title: t('scope.title'),
      group: 'scope',
      node: <ScopeGuard analysis={analysis} />,
    },
    {
      id: 'checklist',
      title: heading('checklist'),
      count: analysis.checklist.length,
      group: 'scope',
      node: <ChecklistSection title={heading('checklist')} analysis={analysis} />,
    },
    {
      id: 'questions',
      title: heading('questions'),
      count: visibleQuestions,
      group: 'questions',
      node: <QuestionsSection title={heading('questions')} analysis={analysis} u={u} />,
    },
    ...(analysis.materials.length
      ? [
          {
            id: 'materials',
            title: heading('materials'),
            count: analysis.materials.length,
            group: 'more',
            node: (
              <Section title={heading('materials')}>
                <ul className="grid gap-2 md:grid-cols-2">
                  {analysis.materials.map((m) => {
                    const sending = m.state === 'client_will_send';
                    return (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-3 rounded-md bg-surface px-4 py-2"
                      >
                        <span className="min-w-0">{m.label}</span>
                        <button
                          type="button"
                          aria-pressed={sending}
                          onClick={() =>
                            useBriefStore
                              .getState()
                              .setMaterialState(m.id, sending ? 'needed' : 'client_will_send')
                          }
                          className={cx(
                            'min-h-9 shrink-0 rounded-full px-3 text-meta font-semibold transition-colors',
                            sending
                              ? 'bg-confirmed-bg text-confirmed'
                              : 'bg-bg text-text-muted shadow-key',
                          )}
                        >
                          {t(sending ? 'brief.clientWillSend' : 'brief.needed')}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Section>
            ),
          },
        ]
      : []),
    ...(analysis.aids.inclusions.length
      ? [
          {
            id: 'inclusions',
            title: heading('inclusions'),
            count: analysis.aids.inclusions.length,
            group: 'more',
            node: (
              <Section title={heading('inclusions')}>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {analysis.aids.inclusions.map((i) => (
                    <li
                      key={i.itemId}
                      className="flex items-baseline justify-between gap-3 rounded-sm px-1 py-1.5"
                    >
                      <span>{i.label}</span>
                      <span
                        className={cx(
                          'text-meta font-medium',
                          i.state === 'included'
                            ? 'text-confirmed'
                            : i.state === 'excluded'
                              ? 'text-text'
                              : 'text-text-subtle',
                        )}
                      >
                        {t(`brief.inclusion.${i.state}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
            ),
          },
        ]
      : []),
    ...(assumptionPoints.length
      ? [
          {
            id: 'assumptions',
            title: heading('assumptions'),
            count: assumptionPoints.length,
            group: 'more',
            node: (
              <Section title={heading('assumptions')}>
                {assumptionPoints.map((p) => (
                  <PointCard key={p.id} point={p} analysis={analysis} u={u} compact dense />
                ))}
              </Section>
            ),
          },
        ]
      : []),
    ...(analysis.changes?.length
      ? [
          {
            id: 'changes',
            title: t('replies.changesTitle'),
            count: analysis.changes.length,
            group: 'more',
            node: (
              <Section title={t('replies.changesTitle')}>
                <ChangesList analysis={analysis} u={u} />
              </Section>
            ),
          },
        ]
      : []),
    {
      id: 'notes',
      title: heading('notes'),
      group: 'more',
      node: (
        <Section title={heading('notes')}>
          <NotesField value={analysis.notes ?? ''} label={heading('notes')} />
        </Section>
      ),
    },
  ];
  const editGroups: BriefGroup[] = [
    { id: 'overview', label: t('brief.tab.overview') },
    {
      id: 'requirements',
      label: t('brief.tab.requirements'),
      count: confirmedPoints.length + unclearPoints.length + missingCore.length,
    },
    { id: 'scope', label: t('brief.tab.scope'), count: analysis.checklist.length },
    { id: 'questions', label: t('brief.tab.questions'), count: visibleQuestions },
    { id: 'more', label: t('brief.tab.more') },
  ];

  // The client version as the same kind of sections: what the PDF and share link say, in tabs.
  const clientBlocks: BriefBlock[] = (clientDoc?.sections ?? []).map((section) => ({
    id: section.id,
    title: section.heading,
    ...(section.items?.length ? { count: section.items.length } : {}),
    group: CLIENT_GROUP[section.id] ?? 'overview',
    node:
      section.id === 'nextStep' ? (
        <section className="grid gap-3">
          <SectionHeading>{section.heading}</SectionHeading>
          <EditableParagraph
            value={analysis.nextStep ?? defaultNextStep(analysis, clientLanguage)}
            edited={analysis.nextStep !== undefined}
            onCommit={(v) => useBriefStore.getState().setNextStep(v)}
            onReset={() => useBriefStore.getState().setNextStep(undefined)}
            label={t('brief.nextStepLabel')}
          />
        </section>
      ) : (
        <DocSection section={section} locale={clientLabelsReady ? clientDoc?.locale : undefined} />
      ),
  }));
  const clientOpen = clientBlocks.find((b) => b.id === 'open')?.count;
  const clientGroups: BriefGroup[] = [
    { id: 'overview', label: t('brief.ctab.overview') },
    { id: 'scope', label: t('brief.ctab.scope') },
    {
      id: 'open',
      label: t('brief.ctab.open'),
      ...(clientOpen !== undefined ? { count: clientOpen } : {}),
    },
    { id: 'signoff', label: t('brief.ctab.signoff') },
  ];
  const blocks = view === 'client' ? clientBlocks : editBlocks;
  const gauge = (
    <div data-tour="gauge" className="rounded-lg bg-bg p-5 shadow-card">
      <ReadinessGauge readiness={analysis.readiness} onDriver={scrollToQuestion} />
    </div>
  );
  const groups = view === 'client' ? clientGroups : editGroups;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,var(--container-doc))_var(--container-rail)] lg:justify-center">
      <PageTitle title={u(analysis.title)} />
      {/* One column that never grows past the screen (the outline's chip bar scrolls inside it). */}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
        <RepliesBanner analysis={analysis} answers={answers} onReview={() => setReviewOpen(true)} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SegmentedControl
            label={t('brief.viewLabel')}
            value={view}
            onChange={(next) => {
              setView(next);
              setParam('tab', null);
            }}
            segments={[
              { value: 'edit', label: t('brief.viewEdit') },
              { value: 'client', label: t('brief.viewClient') },
            ]}
          />
          {view === 'client' && (
            <SegmentedControl
              label={t('brief.clientLanguage')}
              value={clientLanguage}
              onChange={(next) => useSettings.getState().set({ clientLanguage: next })}
              segments={(['en', 'hi'] as const).map((value) => ({
                value,
                label: <span lang={value}>{LANGUAGE_NAMES[value]}</span>,
              }))}
            />
          )}
          <p className="min-w-0 flex-1 basis-60 text-sm text-text-muted">
            {t(view === 'client' ? 'brief.clientViewNote' : 'brief.editViewNote')}
          </p>
        </div>
        <article className="grid min-w-0 content-start gap-6 rounded-xl bg-bg p-5 shadow-card sm:p-8 md:p-10">
          {view === 'client' && clientDoc ? <DocHeader doc={clientDoc} /> : editHeader}
          <div id="brief-tabs" className="scroll-mt-20">
            <BriefTabs
              label={t('brief.sectionsLabel')}
              groups={groups}
              blocks={blocks}
              value={tab}
              onChange={(next) => setParam('tab', next)}
            />
          </div>
        </article>
      </div>

      {/* Desktop rail: readiness and the actions, then the tools. Scrolls on its own if it outgrows the screen. */}
      <aside className="hidden lg:block">
        <div className="sticky top-24 -m-2 grid max-h-[calc(100dvh-7rem)] gap-4 overflow-y-auto p-2">
          {gauge}
          <div className="grid gap-3 rounded-lg bg-bg p-5 shadow-card">
            <div className="flex">
              <Button
                className="flex-1 rounded-r-none"
                leading={<Copy className="size-4" />}
                onClick={() => copy(copyFormat)}
              >
                {t('brief.copyText')}
              </Button>
              <DropdownMenu
                actions={copyMenu}
                trigger={
                  <Button
                    aria-label={t('brief.moreFormats')}
                    className="rounded-l-none border-l border-white/20 px-3"
                  >
                    <ChevronDown className="size-4" />
                  </Button>
                }
              />
            </div>
            <Button
              variant="secondary"
              leading={<Share2 className="size-4" />}
              onClick={() => setShareOpen(true)}
            >
              {t('share.button')}
            </Button>
            <DropdownMenu
              actions={pdfMenu}
              trigger={
                <Button
                  variant="secondary"
                  leading={<FileDown className="size-4" />}
                  trailing={<ChevronDown className="size-4" />}
                  disabled={pdfBusy}
                >
                  {pdfBusy ? t('brief.preparingPdf') : t('brief.exportPdf')}
                </Button>
              }
            />
            <SaveIndicator state={saveState} sample={Boolean(analysis.isSample)} />
          </div>
          <ReplyCheck analysis={analysis} />
          <SitemapCard analysis={analysis} open />
        </div>
      </aside>

      {/* Phone: the sticky action bar, with the rail's tools in a sheet. */}
      {/* Four actions that fit a 360px phone: tighter padding, and the two side labels become icons on the
          narrowest screens (their names stay for screen readers). */}
      <div className="glass fixed inset-x-0 bottom-0 z-40 flex gap-1.5 border-t border-text/8 px-(--margin) pt-3 pb-safe lg:hidden">
        <Button
          className="min-w-0 flex-1 px-3!"
          leading={<Copy className="size-4" />}
          onClick={() => copy(copyFormat)}
        >
          {t('brief.copy')}
        </Button>
        <Button
          variant="secondary"
          className="px-3!"
          leading={<Share2 className="size-4" />}
          onClick={() => setShareOpen(true)}
        >
          <span className="max-[370px]:sr-only">{t('share.short')}</span>
        </Button>
        <DropdownMenu
          actions={copyMenu}
          trigger={
            <Button variant="secondary" aria-label={t('brief.more')} className="px-3!">
              <MoreHorizontal className="size-4" />
            </Button>
          }
        />
        <Button
          variant="secondary"
          className="px-3!"
          leading={<Gauge className="size-4" />}
          onClick={() => setToolsOpen(true)}
          data-tour="tools"
        >
          <span className="max-[370px]:sr-only">{t('brief.tools')}</span>
        </Button>
      </div>
      {shareUsed && (
        <Suspense fallback={null}>
          <ShareDialog analysis={analysis} open={shareOpen} onOpenChange={setShareOpen} />
        </Suspense>
      )}
      <ReviewAnswersDialog
        analysis={analysis}
        pending={answers.pending}
        open={reviewOpen && answers.pending.length > 0}
        onOpenChange={setReviewOpen}
        u={u}
      />
      <Sheet open={toolsOpen} onOpenChange={setToolsOpen} title={t('brief.tools')}>
        <div className="grid gap-4 pb-4">
          <div data-tour="gauge">
            <ReadinessGauge readiness={analysis.readiness} onDriver={scrollToQuestion} />
          </div>
          <SaveIndicator state={saveState} sample={Boolean(analysis.isSample)} />
          <ReplyCheck analysis={analysis} />
          <SitemapCard analysis={analysis} />
        </div>
      </Sheet>
    </div>
  );
}

const pointsWith = (analysis: Analysis, status: 'confirmed' | 'unclear' | 'assumption') =>
  analysis.points.filter((p) => p.status === status);

/** The client version's tabs. */
const CLIENT_GROUP: Partial<Record<BriefSection['id'], string>> = {
  understood: 'overview',
  original: 'overview',
  scope: 'scope',
  open: 'open',
  materials: 'open',
  signoff: 'signoff',
  nextStep: 'signoff',
};

/** "At a glance": a count that opens its tab. */
function GlanceButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-12 items-center justify-between gap-2 rounded-md bg-surface px-4 py-2.5 text-left text-sm font-medium hover:bg-surface-2"
    >
      <span>{children}</span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
    </button>
  );
}

/** Long lists show their first few, then "Show all N". */
function Limited({
  children,
  limit = 5,
  buttonClassName,
}: {
  children: ReactNode[];
  limit?: number;
  buttonClassName?: string;
}) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  if (children.length <= limit + 1) return <>{children}</>;
  return (
    <>
      {all ? children : children.slice(0, limit)}
      <Button
        size="sm"
        variant="ghost"
        className={cx('justify-self-start', buttonClassName)}
        aria-expanded={all}
        onClick={() => setAll((v) => !v)}
      >
        {all ? t('brief.showFewer') : t('brief.showAll', { count: children.length })}
      </Button>
    </>
  );
}

function Section({
  title,
  children,
  empty,
}: {
  title: string;
  children?: ReactNode;
  empty?: string | false;
}) {
  return (
    <section className="grid gap-4">
      <SectionHeading>{title}</SectionHeading>
      {empty ? (
        <p className="text-text-muted">{empty}</p>
      ) : (
        <div className="grid gap-3">{children}</div>
      )}
    </section>
  );
}

function BandBadge({ band, label }: { band: Analysis['readiness']['band']; label: string }) {
  const style = {
    not_ready: 'bg-missing-bg text-missing',
    almost: 'bg-unclear-bg text-unclear',
    ready: 'bg-confirmed-bg text-confirmed',
    not_applicable: 'bg-surface-2 text-text-muted',
  }[band];
  return (
    <span
      className={cx(
        'inline-flex min-h-7 items-center rounded-full px-3 text-meta font-semibold',
        style,
      )}
    >
      {label}
    </span>
  );
}

function SaveIndicator({ state, sample }: { state: string; sample: boolean }) {
  const { t } = useTranslation();
  const text = sample
    ? t('brief.sampleNotSaved')
    : state === 'saving'
      ? t('brief.saving')
      : state === 'failed'
        ? t('brief.saveFailed')
        : t('brief.saved');
  return (
    <p role="status" className="text-center text-meta text-text-muted">
      {text}
    </p>
  );
}

/** The title as a heading you can click into and retype. */
function EditableTitle({ value, onCommit }: { value: string; onCommit: (value: string) => void }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const cancelled = useRef(false);
  const shown = focused ? draft : value;
  return (
    <h1 className="m-0">
      <input
        aria-label={t('brief.titleLabel')}
        value={shown}
        onFocus={() => {
          cancelled.current = false;
          setDraft(value);
          setFocused(true);
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setFocused(false);
          if (!cancelled.current && draft.trim() && draft.trim() !== value) onCommit(draft.trim());
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') cancelled.current = true;
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
        }}
        className="-mx-2 w-[calc(100%+16px)] rounded-sm bg-transparent px-2 font-display-tight text-2xl hover:bg-surface focus:bg-surface focus:shadow-focus focus:outline-none md:text-3xl"
      />
    </h1>
  );
}

/** A paragraph that becomes editable on focus, with "Edited · Reset" once changed. */
function EditableParagraph({
  value,
  edited,
  onCommit,
  onReset,
  label,
}: {
  value: string;
  edited: boolean;
  onCommit: (value: string) => void;
  onReset: () => void;
  label: string;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const cancelled = useRef(false);
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const grow = useAutoGrow(ref, 2, 14);
  useEffect(grow, [grow, value, focused]);
  return (
    <div className="grid gap-2">
      <textarea
        ref={ref}
        aria-label={label}
        value={focused ? draft : value}
        onFocus={() => {
          cancelled.current = false;
          setDraft(value);
          setFocused(true);
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          grow();
        }}
        onBlur={() => {
          setFocused(false);
          if (cancelled.current || draft.trim() === value.trim()) return;
          // Clearing the summary brings back the generated one.
          if (draft.trim()) onCommit(draft.trim());
          else onReset();
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          cancelled.current = true;
          e.currentTarget.blur();
        }}
        className="-mx-2 w-[calc(100%+16px)] resize-none rounded-sm bg-transparent px-2 py-1 text-lg leading-relaxed hover:bg-surface focus:bg-surface focus:shadow-focus focus:outline-none"
      />
      {edited && (
        <p className="flex items-center gap-2 text-meta text-text-muted">
          {t('brief.edited')} ·
          <button
            type="button"
            onClick={onReset}
            className="min-h-9 font-medium text-accent hover:underline"
          >
            {t('brief.reset')}
          </button>
        </p>
      )}
    </div>
  );
}

function NotesField({ value, label }: { value: string; label: string }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const grow = useAutoGrow(ref, 3, 16);
  const [draft, setDraft] = useState(value);
  useEffect(grow, [grow, draft]);
  return (
    <textarea
      ref={ref}
      aria-label={label}
      placeholder={t('brief.notesPlaceholder')}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        useBriefStore.getState().setNotes(e.target.value);
      }}
      className="w-full resize-none rounded-md bg-surface px-4 py-3 shadow-focus-off placeholder:text-text-subtle focus:bg-bg focus:shadow-focus focus:outline-none"
    />
  );
}

function OriginalSection({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  /** The client's answers through a share link, under their request. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <section className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <SectionHeading>{title}</SectionHeading>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {t(open ? 'brief.hide' : 'brief.show')}
        </Button>
      </div>
      <blockquote
        className={cx(
          'm-0 rounded-md bg-surface px-5 py-4 font-display text-quote whitespace-pre-wrap',
          !open && 'line-clamp-3',
        )}
      >
        {text}
      </blockquote>
      {children}
    </section>
  );
}

/** Checklist rows: tick, rename, move up or down, delete (with Undo); plus "Add item". */
function ChecklistSection({ title, analysis }: { title: string; analysis: Analysis }) {
  const { t } = useTranslation();
  const store = useBriefStore.getState();
  const [adding, setAdding] = useState('');
  const list = analysis.checklist;
  return (
    <section className="grid gap-4">
      <SectionHeading>{title}</SectionHeading>
      <ul className="grid gap-1">
        {list.map((item, i) => (
          <li
            key={item.id}
            className="group flex flex-wrap items-center gap-x-2 rounded-md px-2 hover:bg-surface sm:flex-nowrap"
          >
            <Checkbox
              label={<span className="sr-only">{item.label}</span>}
              checked={item.done}
              onChange={(done) => store.toggleChecklist(item.id, done)}
            />
            <InlineText
              value={item.label}
              label={t('brief.itemLabel')}
              onCommit={(v) => store.editChecklist(item.id, v)}
              className={cx('min-w-0 flex-1', item.done && 'text-text-muted line-through')}
            />
            <StatusBadge status={item.status === 'confirmed' ? 'confirmed' : 'tbc'} size="sm" />
            <RowTools
              index={i}
              length={list.length}
              onMove={(d) => store.moveChecklist(item.id, d)}
              onDelete={() => {
                const undo = store.deleteChecklist(item.id);
                toast(t('brief.itemDeleted'), {
                  action: { label: t('ui.undo'), onClick: undo },
                  duration: UNDO_MS,
                });
              }}
            />
          </li>
        ))}
      </ul>
      <AddRow
        value={adding}
        onChange={setAdding}
        placeholder={t('brief.addItemPlaceholder')}
        button={t('brief.addItem')}
        onAdd={() => {
          store.addChecklist(adding.trim());
          setAdding('');
        }}
      />
    </section>
  );
}

/** Numbered questions with their options; edit, move, delete, add, and promote from "More questions". */
function QuestionsSection({
  title,
  analysis,
  u,
}: {
  title: string;
  analysis: Analysis;
  u: (text: string) => string;
}) {
  const { t } = useTranslation();
  const store = useBriefStore.getState();
  const [adding, setAdding] = useState('');
  const [more, setMore] = useState(false);
  const sorted = [...analysis.questions].sort((a, b) => a.rank - b.rank);
  const visible = sorted.filter((q) => q.visible);
  const hidden = sorted.filter((q) => !q.visible);
  return (
    <section className="grid gap-4">
      <SectionHeading>{title}</SectionHeading>
      <ol className="grid gap-3">
        {visible.map((q, i) => (
          <li
            key={q.id}
            id={`bq-${q.id}`}
            className="grid grid-cols-[1.75rem_1fr_auto] items-start gap-x-1 rounded-md px-2 py-1.5 hover:bg-surface"
          >
            <span className="pt-1 font-display text-lg text-text-muted tabular-nums">{i + 1}</span>
            <div className="grid min-w-0 gap-2">
              <InlineText
                value={u(q.text)}
                label={t('brief.questionLabel')}
                onCommit={(v) => store.editQuestion(q.id, v)}
              />
              {q.options.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {q.options.map((o) => (
                    <li
                      key={o}
                      className="rounded-full bg-surface-2 px-2.5 py-1 text-meta text-text-muted"
                    >
                      {o}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <RowTools
              index={i}
              length={visible.length}
              onMove={(d) => store.moveQuestion(q.id, d)}
              onDelete={() => {
                const undo = store.deleteQuestion(q.id);
                toast(t('brief.questionDeleted'), {
                  action: { label: t('ui.undo'), onClick: undo },
                  duration: UNDO_MS,
                });
              }}
            />
          </li>
        ))}
      </ol>
      {hidden.length > 0 && (
        <div className="grid gap-2">
          <Button
            variant="ghost"
            className="justify-self-start"
            aria-expanded={more}
            onClick={() => setMore((m) => !m)}
            trailing={
              <ChevronDown className={cx('size-4 transition-transform', more && 'rotate-180')} />
            }
          >
            {more
              ? t('review.fewerQuestions')
              : t('review.moreQuestions', { count: hidden.length })}
          </Button>
          {more && (
            <ul className="grid gap-2">
              {hidden.map((q) => (
                <li
                  key={q.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-surface px-4 py-2.5"
                >
                  <span className="min-w-0 flex-1 text-text-muted">{u(q.text)}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    leading={<Plus className="size-4" />}
                    onClick={() => store.showQuestion(q.id)}
                  >
                    {t('brief.addToTop')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <AddRow
        value={adding}
        onChange={setAdding}
        placeholder={t('brief.addQuestionPlaceholder')}
        button={t('brief.addQuestion')}
        onAdd={() => {
          store.addQuestion(adding.trim());
          setAdding('');
        }}
      />
    </section>
  );
}

/**
 * Text you can click into and edit; it wraps and grows like the text it shows. Enter or leaving the field
 * saves, Shift+Enter is ignored (one line of meaning), Esc cancels.
 */
function InlineText({
  value,
  label,
  onCommit,
  className,
}: {
  value: string;
  label: string;
  onCommit: (v: string) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const field = useRef<HTMLTextAreaElement | null>(null);
  // Esc blurs the field; the blur handler must not save what Esc just threw away.
  const cancelled = useRef(false);
  const grow = useAutoGrow(field, 1, 8);
  const shown = focused ? draft : value;
  useLayoutEffect(grow, [grow, shown]);
  useEffect(() => {
    window.addEventListener('resize', grow);
    return () => window.removeEventListener('resize', grow);
  }, [grow]);
  return (
    <textarea
      ref={field}
      rows={1}
      aria-label={label}
      value={shown}
      onFocus={() => {
        cancelled.current = false;
        setDraft(value);
        setFocused(true);
      }}
      onChange={(e) => setDraft(e.target.value.replace(/\s*\n\s*/g, ' '))}
      onBlur={() => {
        setFocused(false);
        const next = draft.trim();
        if (!cancelled.current && next && next !== value) onCommit(next);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === 'Escape') {
          cancelled.current = true;
          e.currentTarget.blur();
        }
      }}
      className={cx(
        'block w-full resize-none rounded-sm bg-transparent px-2 py-2.5 leading-snug hover:bg-bg focus:bg-bg focus:shadow-focus focus:outline-none',
        className,
      )}
    />
  );
}

function RowTools({
  index,
  length,
  onMove,
  onDelete,
}: {
  index: number;
  length: number;
  onMove: (d: -1 | 1) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  return (
    <span className="flex shrink-0 items-center opacity-100 sm:opacity-60 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
      <IconButton
        size="sm"
        label={t('brief.moveUp')}
        icon={<ArrowUp />}
        disabled={index === 0}
        onClick={() => onMove(-1)}
      />
      <IconButton
        size="sm"
        label={t('brief.moveDown')}
        icon={<ArrowDown />}
        disabled={index === length - 1}
        onClick={() => onMove(1)}
      />
      <IconButton size="sm" label={t('ui.delete')} icon={<Trash2 />} onClick={onDelete} />
    </span>
  );
}

function AddRow({
  value,
  onChange,
  placeholder,
  button,
  onAdd,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  button: string;
  onAdd: () => void;
}) {
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onAdd();
      }}
    >
      <input
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-h-11 min-w-0 flex-1 rounded-md bg-surface px-4 placeholder:text-text-subtle focus:bg-bg focus:shadow-focus focus:outline-none"
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={!value.trim()}
        leading={<Plus className="size-4" />}
      >
        {button}
      </Button>
    </form>
  );
}
