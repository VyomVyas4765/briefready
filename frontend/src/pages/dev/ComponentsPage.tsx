import type { Analysis, Point } from '@briefready/shared';
import { prepareTextInput, rulesPipeline } from '@briefready/shared';
import { ArrowRightLeft, Copy, Pencil, Share2, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InstallPrompt, KeyboardShortcutsDialog } from '../../components/app/Extras';
import { Brand } from '../../components/Brand';
import { ImpactDots, QuoteChip, ReadingChips } from '../../components/brief/Bits';
import { HighlightTextArea } from '../../components/brief/HighlightTextArea';
import { ItemCard } from '../../components/brief/ItemCard';
import { ReadinessGauge } from '../../components/brief/ReadinessGauge';
import { SenderPicker } from '../../components/brief/SenderPicker';
import { SitemapDiagram } from '../../components/brief/SitemapDiagram';
import type { BadgeStatus } from '../../components/brief/StatusBadge';
import { StatusBadge } from '../../components/brief/StatusBadge';
import { PageTitle } from '../../components/PageTitle';
import { QuillWriter } from '../../components/progress/QuillWriter';
import type { StageItem } from '../../components/progress/StageProgress';
import { StageProgress } from '../../components/progress/StageProgress';
import { StepIndicator } from '../../components/progress/StepIndicator';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { Dialog } from '../../components/ui/Dialog';
import { TextArea, TextField } from '../../components/ui/Field';
import { FileDrop } from '../../components/ui/FileDrop';
import { IconButton } from '../../components/ui/IconButton';
import { Kbd, modKey } from '../../components/ui/Kbd';
import { DropdownMenu, Popover, Tooltip } from '../../components/ui/Overlays';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Select } from '../../components/ui/Select';
import { Sheet } from '../../components/ui/Sheet';
import { Banner, EmptyState, ErrorState, Skeleton, SkeletonCard } from '../../components/ui/States';
import { Tabs, TabPanel } from '../../components/ui/Tabs';
import { TextLink } from '../../components/ui/TextLink';
import { Toaster, toast } from '../../components/ui/Toaster';
import { Checkbox, RadioGroup, Switch } from '../../components/ui/Toggles';
import '../../i18n/extra';

const BAKERY =
  'Hi bhaiya, mujhe apni bakery ke liye ek simple website chahiye. Kuch Zomato jaisa jisme menu dikhe aur log online order kar sakein. Photos main bhej dunga. Diwali se pehle ho jaye toh best hai, budget zyada nahi hai.';

const STAGE_KEYS = ['read', 'quotes', 'readers', 'missing', 'questions'] as const;

/**
 * Dev-only gallery (docs/04 §4): every component in its states, fed with the rules engine's real output for
 * the bakery sample. Not part of production builds.
 */
export function ComponentsPage() {
  const { t } = useTranslation();
  const analysis = useMemo<Analysis>(
    () =>
      rulesPipeline(prepareTextInput(BAKERY), {
        id: 'gallery',
        now: new Date('2026-12-08T10:00:00Z'),
      }),
    [],
  );
  const first = (status: Point['status']) => analysis.points.find((p) => p.status === status);
  const confirmed = first('confirmed');
  const unclear = analysis.points.find(
    (p) => p.status === 'unclear' && p.ambiguity?.readings.length,
  );
  const missing = analysis.missing[0];

  const [text, setText] = useState(BAKERY);
  const [mode, setMode] = useState<'freelancer' | 'client'>('freelancer');
  const [pile, setPile] = useState<'confirmed' | 'unclear' | 'missing'>('confirmed');
  const [type, setType] = useState('auto');
  const [hideContacts, setHideContacts] = useState(true);
  const [done, setDone] = useState(false);
  const [copyFormat, setCopyFormat] = useState<'text' | 'whatsapp' | 'markdown'>('text');
  const [selectedChip, setSelectedChip] = useState('Within a month');
  const [statement, setStatement] = useState(confirmed?.statement ?? 'Online ordering');
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [sender, setSender] = useState('[NAME_1]');

  // A pretend analysis run for the stage list and the quill.
  const [stageAt, setStageAt] = useState(-1);
  useEffect(() => {
    if (stageAt < 0 || stageAt > STAGE_KEYS.length) return;
    const timer = window.setTimeout(() => setStageAt((n) => n + 1), 1600);
    return () => window.clearTimeout(timer);
  }, [stageAt]);
  const stages: StageItem[] = STAGE_KEYS.map((key, i) => ({
    id: key,
    label: t(`stages.${key}`),
    status: stageAt < 0 ? 'pending' : i < stageAt ? 'done' : i === stageAt ? 'active' : 'pending',
  }));
  const running = stageAt >= 0 && stageAt < STAGE_KEYS.length;
  const finished = stageAt >= STAGE_KEYS.length;

  return (
    <div className="min-h-dvh bg-surface">
      <PageTitle title="Components" />
      <header className="mx-auto flex max-w-content items-center justify-between gap-4 px-(--margin) py-6">
        <Brand />
        <span className="text-sm text-text-muted">Dev only · Stage 4 design system</span>
      </header>
      <main className="mx-auto grid max-w-content grid-cols-[minmax(0,1fr)] gap-14 px-(--margin) pb-24">
        <div className="grid gap-3">
          <h1 className="font-display-tight text-3xl">Component gallery</h1>
          <p className="max-w-[62ch] text-lg text-text-muted">
            Every BriefReady component in its states. Data comes from the rules engine run on the
            bakery sample, so what you see is what the app will show.
          </p>
        </div>

        <Section title="Buttons and keys">
          <Row>
            <Button>Analyse request</Button>
            <Button variant="secondary">See an example</Button>
            <Button variant="ghost">More questions (4)</Button>
            <Button variant="danger" leading={<Trash2 className="size-4" />}>
              Delete all my data
            </Button>
          </Row>
          <Row>
            <Button size="lg" trailing={<Kbd tone="onAccent">{modKey()} ↵</Kbd>}>
              Analyse request
            </Button>
            <Button size="sm" variant="secondary" leading={<Copy className="size-4" />}>
              Copy text
            </Button>
            <Button loading>Preparing PDF…</Button>
            <Button disabled>Paste a request to start</Button>
          </Row>
          <Row>
            <IconButton label="Edit" icon={<Pencil />} />
            <IconButton label="Share" icon={<Share2 />} variant="secondary" />
            <Kbd>{modKey()}</Kbd>
            <Kbd>Enter</Kbd>
            <TextLink to="/app/examples">More examples →</TextLink>
          </Row>
        </Section>

        <Section title="Inputs">
          <Card>
            <HighlightTextArea
              label={t('home.inputLabel')}
              value={text}
              onChange={setText}
              placeholder={t('home.placeholder')}
            />
          </Card>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2">
            <Card className="grid gap-5">
              <SegmentedControl
                label="Mode"
                value={mode}
                onChange={setMode}
                segments={[
                  { value: 'freelancer', label: "Reviewing a client's request" },
                  { value: 'client', label: 'Checking my own request' },
                ]}
              />
              <Tabs
                label="Piles"
                value={pile}
                onChange={setPile}
                tabs={[
                  {
                    value: 'confirmed',
                    label: 'Confirmed',
                    count: analysis.points.filter((p) => p.status === 'confirmed').length,
                  },
                  {
                    value: 'unclear',
                    label: 'Unclear',
                    count: analysis.points.filter((p) => p.status === 'unclear').length,
                  },
                  { value: 'missing', label: 'Missing', count: analysis.missing.length },
                ]}
              >
                <TabPanel value="confirmed" className="pt-3 text-sm text-text-muted">
                  Confirmed pile panel
                </TabPanel>
                <TabPanel value="unclear" className="pt-3 text-sm text-text-muted">
                  Unclear pile panel
                </TabPanel>
                <TabPanel value="missing" className="pt-3 text-sm text-text-muted">
                  Missing pile panel
                </TabPanel>
              </Tabs>
              <Row>
                <Select
                  label="Project type"
                  inlineLabel
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  options={[
                    { value: 'auto', label: 'Auto' },
                    { value: 'website', label: 'Website' },
                    { value: 'ecommerce', label: 'Online store' },
                  ]}
                />
                <FileDrop
                  accept=".txt,.zip"
                  label="Import WhatsApp chat"
                  onFile={(f) => toast(`Picked ${f.name}`)}
                />
              </Row>
              <SegmentedControl
                label="Copy format"
                value={copyFormat}
                onChange={setCopyFormat}
                segments={[
                  { value: 'text', label: 'Text' },
                  { value: 'whatsapp', label: 'WhatsApp' },
                  { value: 'markdown', label: 'Markdown' },
                ]}
              />
            </Card>
            <Card className="grid gap-4">
              <TextField
                label="Your name"
                placeholder="Riya Sharma"
                hint="Shown on briefs you export. Stored on this device."
              />
              <TextField
                label="Email"
                defaultValue="riya@"
                error="That email doesn't look complete."
              />
              <TextArea
                label="Notes"
                placeholder="Anything agreed on a call…"
                minRows={2}
                maxRows={6}
              />
              <Switch
                label="Hide contact details in shared links"
                hint="On by default"
                checked={hideContacts}
                onChange={setHideContacts}
              />
              <Checkbox label="Design preview for approval" checked={done} onChange={setDone} />
              <RadioGroup
                label="Motion"
                value="system"
                onChange={() => undefined}
                options={[
                  { value: 'system', label: 'Follow my device', hint: 'Uses your system setting' },
                  { value: 'reduced', label: 'Reduced' },
                ]}
              />
            </Card>
          </div>
          <Row>
            {['Modern website', 'Bakery in Hinglish', 'Gym app', 'Chat with mixed messages'].map(
              (s) => (
                <Chip key={s} onClick={() => toast(s)}>
                  {s}
                </Chip>
              ),
            )}
          </Row>
          <Row>
            {['Within a week', 'Within a month', 'No fixed date'].map((s) => (
              <Chip key={s} selected={selectedChip === s} onClick={() => setSelectedChip(s)}>
                {s}
              </Chip>
            ))}
            <Chip onRemove={() => toast('Removed')} removeLabel="Remove filter Website">
              Website
            </Chip>
          </Row>
        </Section>

        <Section title="Status">
          <Row>
            {(['confirmed', 'unclear', 'missing', 'assumption', 'tbc'] as BadgeStatus[]).map(
              (s) => (
                <StatusBadge key={s} status={s} />
              ),
            )}
          </Row>
          <Row>
            {(['confirmed', 'unclear', 'missing'] as BadgeStatus[]).map((s) => (
              <StatusBadge key={s} status={s} clientMode />
            ))}
            <StatusBadge status="confirmed" size="sm" />
            <ImpactDots value={4} />
          </Row>
        </Section>

        <Section title="Items">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
            {confirmed && (
              <ItemCard
                status="confirmed"
                statement={statement}
                onCommit={(next) => {
                  setStatement(next);
                  toast('Saved');
                }}
                actions={[
                  { label: 'Edit', icon: <Pencil />, onSelect: () => undefined },
                  { label: 'Move to Unclear', icon: <ArrowRightLeft />, onSelect: () => undefined },
                  {
                    label: 'Delete',
                    icon: <Trash2 />,
                    tone: 'danger',
                    onSelect: () =>
                      toast('Deleted', {
                        action: { label: 'Undo', onClick: () => undefined },
                        duration: 6000,
                      }),
                  },
                ]}
                meta={
                  <>
                    <span>{t(`brief.who.${confirmed.whoDecides}`)}</span>
                    <span className="inline-flex items-center gap-1.5">
                      Impact <ImpactDots value={confirmed.impact} />
                    </span>
                  </>
                }
              >
                {confirmed.quotes.map((q) => (
                  <QuoteChip
                    key={q.span.start}
                    text={q.text}
                    onLocate={() => toast('Located in the original request')}
                  />
                ))}
              </ItemCard>
            )}
            {unclear && (
              <ItemCard
                status="unclear"
                actions={[{ label: 'Mark as confirmed', onSelect: () => undefined }]}
              >
                <QuoteChip text={unclear.quotes[0]?.text ?? ''} verified={false} />
                <p className="-mt-1 text-control text-text-muted">{unclear.statement}</p>
                <ReadingChips
                  readings={(unclear.ambiguity?.readings ?? []).map((r, i) => ({
                    text: r.text,
                    count: r.count || [2, 1, 1][i] || 1,
                  }))}
                />
              </ItemCard>
            )}
            {missing && (
              <ItemCard
                status="missing"
                statement={missing.label}
                meta={<span>{t(`brief.who.${missing.whoDecides}`)}</span>}
                footer={
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary">
                      Add answer
                    </Button>
                    <Button size="sm" variant="ghost">
                      Not needed
                    </Button>
                  </div>
                }
              >
                <p className="-mt-1 text-control text-text-muted">
                  {missing.why} Not mentioned yet.
                </p>
              </ItemCard>
            )}
            <ItemCard status="assumption" statement="Live by 20 October" pulse>
              <p className="-mt-1 text-sm text-text-muted">
                Added by you, not in the client's message · “Agreed on call”
              </p>
            </ItemCard>
          </div>
          <QuoteChip text="Haan, theek hai" context="Should the menu show prices too?" />
        </Section>

        <Section title="Brief tools">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2">
            <Card>
              <ReadinessGauge
                readiness={analysis.readiness}
                onDriver={(id) => toast(`Scroll to ${id}`)}
              />
            </Card>
            <Card className="grid content-start gap-6">
              <ReadinessGauge readiness={analysis.readiness} compact />
              <ReadinessGauge readiness={{ score: 86, band: 'ready', drivers: [] }} compact />
              {analysis.sitemap && <SitemapDiagram root={analysis.sitemap} />}
            </Card>
          </div>
        </Section>

        <Section title="Progress">
          <Card className="grid gap-6">
            <StepIndicator current="review" analysing={running} hrefs={{ paste: '/app' }} />
            <StepIndicator
              current="brief"
              clientMode
              hrefs={{ paste: '/app', review: '/app/review/x' }}
            />
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 md:grid-cols-[1fr_auto]">
              <StageProgress stages={stages} />
              <QuillWriter
                label={
                  stageAt >= 0 && stageAt < STAGE_KEYS.length
                    ? t(`stages.${STAGE_KEYS[stageAt]!}`)
                    : t('stages.read')
                }
                done={finished}
              />
            </div>
            <Row>
              <Button size="sm" onClick={() => setStageAt(0)} disabled={running}>
                Run a pretend analysis
              </Button>
            </Row>
          </Card>
        </Section>

        <Section title="Overlays">
          <Row>
            <Button variant="secondary" onClick={() => setDialog(true)}>
              Share dialog
            </Button>
            <Button variant="secondary" onClick={() => setSheet(true)}>
              Bottom sheet
            </Button>
            <Popover trigger={<Button variant="secondary">Popover</Button>}>
              <p className="text-sm text-text-muted">Masked before analysis</p>
              <p className="mt-1 font-medium">1 phone number, 1 email</p>
            </Popover>
            <Tooltip content="Copies the brief as plain text">
              <Button variant="secondary">Tooltip</Button>
            </Tooltip>
            <DropdownMenu
              align="start"
              trigger={<Button variant="secondary">Menu</Button>}
              actions={[
                { label: 'Copy for WhatsApp', onSelect: () => toast('Copied') },
                { label: 'Copy Markdown', onSelect: () => toast('Copied') },
                { label: 'Delete', tone: 'danger', onSelect: () => undefined },
              ]}
            />
            <Button variant="secondary" onClick={() => toast('Copied')}>
              Toast
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                toast('Brief deleted', {
                  action: { label: 'Undo', onClick: () => toast('Restored') },
                  duration: 6000,
                })
              }
            >
              Undo toast
            </Button>
            <Button variant="secondary" onClick={() => setShortcuts(true)}>
              Shortcuts
            </Button>
          </Row>
          <Dialog
            open={dialog}
            onOpenChange={setDialog}
            title="Share this brief"
            description="Anyone with this link can view this brief for 7 days."
            footer={
              <>
                <Button variant="secondary" onClick={() => setDialog(false)}>
                  Cancel
                </Button>
                <Button onClick={() => setDialog(false)}>Create link</Button>
              </>
            }
          >
            <Switch
              label="Hide contact details"
              checked={hideContacts}
              onChange={setHideContacts}
            />
          </Dialog>
          <Sheet
            open={sheet}
            onOpenChange={setSheet}
            title={t('chat.whoIsClient')}
            description="We picked the sender who wrote most like a client."
            footer={
              <Button className="w-full" onClick={() => setSheet(false)}>
                Use this client
              </Button>
            }
          >
            <SenderPicker
              value={sender}
              onChange={setSender}
              senders={[
                {
                  name: '[NAME_1]',
                  messages: 12,
                  preview: 'Hi bhaiya, bakery ke liye website chahiye, Zomato jaisa',
                },
                { name: 'You', messages: 9, preview: 'Sure. Kitne pages chahiye?' },
              ]}
            />
          </Sheet>
          <KeyboardShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
        </Section>

        <Section title="States">
          <div className="grid gap-3">
            <Banner
              tone="quick"
              title="Quick mode"
              action={
                <Button size="sm" variant="secondary">
                  Try full analysis again
                </Button>
              }
            >
              {t('notices.quickMode')}
            </Banner>
            <Banner tone="offline">{t('notices.offline')}</Banner>
            <Banner tone="info">{t('notices.truncated')}</Banner>
            <Banner tone="warning">{t('notices.injection')}</Banner>
            <Banner tone="success">{t('notices.ready')}</Banner>
            <InstallPrompt onInstall={() => undefined} onDismiss={() => undefined} />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2">
            <Card>
              <EmptyState
                title={t('briefs.emptyTitle')}
                actions={
                  <>
                    <Button>New brief</Button>
                    <Button variant="secondary">See an example</Button>
                  </>
                }
              >
                {t('briefs.emptyBody')}
              </EmptyState>
            </Card>
            <Card>
              <ErrorState
                title={t('errors.networkTitle')}
                actions={<Button variant="secondary">Try again</Button>}
              >
                {t('errors.network')}
              </ErrorState>
            </Card>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
            <SkeletonCard />
            <div className="grid content-start gap-3 rounded-lg bg-bg p-5">
              <Skeleton className="h-8 w-1/2" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </div>
          </div>
        </Section>
      </main>
      {/* The gallery sits outside the app shell, so it brings its own toast container. */}
      <Toaster />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <h2 className="font-display-tight text-2xl">{title}</h2>
      {children}
    </section>
  );
}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={`content-start rounded-lg bg-bg p-6 shadow-card ${className ?? ''}`}>
      {children}
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>;
}
