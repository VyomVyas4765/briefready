import type { AnalysisInput, Mode, ProjectTypeId } from '@briefready/shared';
import type { ChatState } from '../components/brief/ChatClientSheet';
import {
  ChatParseError,
  decisionMaps,
  prepareChatInput,
  prepareTextInput,
} from '@briefready/shared';
import {
  ArrowRight,
  CirclePlay,
  ExternalLink,
  MessagesSquare,
  Mic,
  PhoneCall,
  X,
} from 'lucide-react';
import type { KeyboardEvent } from 'react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { HighlightTextArea } from '../components/brief/HighlightTextArea';
import { RecentBriefs } from '../components/brief/RecentBriefs';
import { PageTitle } from '../components/PageTitle';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { FileDrop, openFilePicker } from '../components/ui/FileDrop';
import { Kbd, modKey } from '../components/ui/Kbd';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { Select } from '../components/ui/Select';
import { AiStatus } from '../components/AiStatus';
import { InstallOffer } from '../components/app/InstallOffer';
import { Spinner } from '../components/ui/Spinner';
import { Banner } from '../components/ui/States';
import { saveMedia } from '../db/db';
import { readChatFile } from '../lib/chatImport';
import { isEmbedded } from '../lib/embed';
import type { PickedMedia } from '../lib/media';
import { useOnline } from '../lib/useOnline';
import type { SampleInfo } from '../lib/samples';
import { loadSampleIndex, sampleAnalysisId } from '../lib/samples';
import { startTour } from '../lib/tour';
import { useBriefStore } from '../state/briefStore';
import { useSettings } from '../state/settings';

const ChatClientSheet = lazy(async () => ({
  default: (await import('../components/brief/ChatClientSheet')).ChatClientSheet,
}));
// Voice notes and screenshots: the sheet (and the schemas it checks replies with) load when first opened.
const MediaSheet = lazy(async () => ({
  default: (await import('../components/media/MediaSheet')).MediaSheet,
}));

/** A voice note or a screenshot (by type, or by name for files the browser can't type, like .opus). */
const isMedia = (file: File) =>
  /^(?:audio|image)\//.test(file.type) ||
  /\.(?:opus|ogg|oga|m4a|mp3|wav|webm|png|jpe?g|webp)$/i.test(file.name);

/** Step 1 (docs/04 §5.2): paste a request or import a chat, pick the mode, analyse. */
export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const analyse = useBriefStore((s) => s.analyse);
  const text = useBriefStore((s) => s.draftText);
  const setText = useBriefStore((s) => s.setDraftText);
  const online = useOnline();

  const [mode, setMode] = useState<Mode>(() => useSettings.getState().defaultMode);
  const [type, setType] = useState<'auto' | ProjectTypeId>('auto');
  const [chat, setChat] = useState<ChatState | null>(null);
  const [picking, setPicking] = useState<ChatState | null>(null);
  const [sheetUsed, setSheetUsed] = useState(false);
  const [reading, setReading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [samples, setSamples] = useState<SampleInfo[]>([]);
  // /app?media=1 (the extension panel's "Record in a new tab") opens the voice note sheet straight away.
  const [params, setParams] = useSearchParams();
  const [media, setMedia] = useState<{ open: boolean; key: number; dropped: File[] | null }>(() => {
    const open = params.get('media') === '1';
    return { open, key: open ? 1 : 0, dropped: null };
  });
  useEffect(() => {
    if (params.has('media')) setParams({}, { replace: true });
  }, [params, setParams]);
  const openMedia = (dropped: File[] | null = null) =>
    setMedia((m) => ({ open: true, key: m.key + 1, dropped }));
  const dropArea = useRef<HTMLDivElement>(null);
  // In the extension's side panel the microphone isn't available: the live call opens in a tab.
  const [embedded] = useState(isEmbedded);

  useEffect(() => {
    void loadSampleIndex().then((all) => setSamples(all.filter((s) => s.featured)));
  }, []);

  const canAnalyse = Boolean(chat) || text.trim().length > 0;
  const title = t(mode === 'client' ? 'home.titleClient' : 'home.title');

  const start = () => {
    if (!canAnalyse) return;
    const input = chat ? prepareChatInput(chat.parsed, chat.client).input : prepareTextInput(text);
    const id = analyse({ input, mode, ...(type !== 'auto' ? { typeHint: type } : {}) });
    navigate(`/app/review/${id}`);
  };
  /** The voice note or screenshots, read and masked: analysed as a chat, the files kept on this device. */
  const startFromMedia = (input: AnalysisInput, files: PickedMedia) => {
    const id = analyse({ input, mode, ...(type !== 'auto' ? { typeHint: type } : {}) });
    void saveMedia({ id, kind: files.kind, files: files.files }).catch(() => undefined);
    setMedia((m) => ({ ...m, open: false }));
    navigate(`/app/review/${id}`);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      start();
    }
  };
  const onFile = async (file: File) => {
    setChatError(null);
    setReading(true);
    try {
      const parsed = await readChatFile(file);
      setSheetUsed(true);
      setPicking({
        parsed,
        client: parsed.suggestedClient ?? parsed.senders[0]?.name ?? '',
        fileName: file.name,
      });
    } catch (error) {
      setChatError(error instanceof ChatParseError ? t('home.chatError') : t('home.chatError'));
    } finally {
      setReading(false);
    }
  };

  const typeOptions = [
    { value: 'auto', label: t('home.typeAuto') },
    ...decisionMaps.projectTypes.map((p) => ({ value: p.id, label: p.label })),
  ];

  return (
    <section className="mx-auto grid max-w-home gap-6 md:gap-8">
      <PageTitle title={title} />
      <div className="grid gap-4">
        <h1 className="font-display-tight text-2xl md:text-3xl">{title}</h1>
        <div className="grid gap-2">
          <SegmentedControl
            label={t('home.modeLabel')}
            value={mode}
            onChange={setMode}
            segments={[
              { value: 'freelancer', label: t('home.modeFreelancer') },
              { value: 'client', label: t('home.modeClient') },
            ]}
          />
          <p className="text-sm text-text-muted">
            {t(mode === 'client' ? 'home.modeHintClient' : 'home.modeHint')}
          </p>
        </div>
      </div>

      {!online && <Banner tone="offline">{t('notices.offline')}</Banner>}

      <div className="rounded-xl bg-bg p-4 shadow-card md:p-6" ref={dropArea}>
        <FileDrop
          accept=".txt,.zip,text/plain,application/zip"
          label={t('home.importChat')}
          onFile={onFile}
          onDropFiles={(files) => {
            if (files.some(isMedia)) openMedia(files);
            else if (files[0]) void onFile(files[0]);
          }}
        >
          {chat ? (
            <ChatPreview
              chat={chat}
              onChange={() => setPicking(chat)}
              onRemove={() => setChat(null)}
            />
          ) : (
            <HighlightTextArea
              label={t('home.inputLabel')}
              hideLabel
              value={text}
              onChange={setText}
              onKeyDown={onKeyDown}
              placeholder={t('home.placeholder')}
            />
          )}
        </FileDrop>

        {reading && (
          <p className="mt-3 inline-flex items-center gap-2 text-sm text-text-muted" role="status">
            <Spinner className="size-4" /> {t('home.readingChat')}
          </p>
        )}
        {chatError && (
          <Banner tone="warning" className="mt-3">
            {chatError}
          </Banner>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <Select
            label={t('home.typeLabel')}
            inlineLabel
            value={type}
            onChange={(e) => setType(e.target.value as typeof type)}
            options={typeOptions}
          />
          <Button
            variant="secondary"
            leading={<MessagesSquare className="size-[18px]" />}
            onClick={() => openFilePicker(dropArea.current)}
          >
            {t('home.importChat')}
          </Button>
          <Button
            variant="secondary"
            leading={<Mic className="size-[18px]" />}
            onClick={() => openMedia()}
          >
            {t('home.mediaButton')}
          </Button>
          <Button asChild variant="secondary">
            <Link to="/app/call" {...(embedded && { target: '_blank', rel: 'noopener' })}>
              <PhoneCall aria-hidden="true" className="size-[18px]" />
              {t('home.callButton')}
              {embedded && (
                <>
                  <ExternalLink aria-hidden="true" className="size-4 text-text-muted" />
                  <span className="sr-only">{t('nav.opensInTab')}</span>
                </>
              )}
            </Link>
          </Button>
          <div className="ml-auto hidden md:block">
            <Button
              size="lg"
              disabled={!canAnalyse}
              onClick={start}
              trailing={<Kbd tone="onAccent">{modKey()} ↵</Kbd>}
            >
              {t('home.analyse')}
            </Button>
          </div>
        </div>
        {!canAnalyse && (
          <p className="mt-3 text-sm text-text-muted md:text-right">{t('home.emptyHint')}</p>
        )}
        <AiStatus className="mt-3" />
        <p className="mt-4 text-sm text-text-muted">{t('pages.home.body')}</p>
      </div>

      {samples.length > 0 && (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h2 className="text-sm font-medium text-text-muted">{t('home.trySample')}</h2>
            <button
              type="button"
              onClick={startTour}
              className="-my-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-accent hover:bg-accent-soft"
            >
              <CirclePlay aria-hidden="true" className="size-4" /> {t('home.tour')}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {samples.map((s) => (
              <Chip key={s.id} onClick={() => navigate(`/app/review/${sampleAnalysisId(s.id)}`)}>
                {s.chipLabel}
              </Chip>
            ))}
            <Link
              to="/app/examples"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-accent hover:bg-accent-soft"
            >
              {t('home.moreExamples')} <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </div>
      )}

      <InstallOffer />

      <RecentBriefs />

      {/* Phone: Analyse rides above the tab bar once there's something to analyse. */}
      {canAnalyse && (
        <div className="glass fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 border-t border-text/8 px-(--margin) py-3 md:hidden">
          <Button size="lg" className="w-full" onClick={start}>
            {t('home.analyse')}
          </Button>
        </div>
      )}

      {media.key > 0 && (
        <Suspense fallback={null}>
          <MediaSheet
            key={media.key}
            open={media.open}
            onOpenChange={(open) => setMedia((m) => ({ ...m, open }))}
            dropped={media.dropped}
            onReady={startFromMedia}
          />
        </Suspense>
      )}

      {/* Loads with the first chat import: the dialog library isn't part of Home's first download. */}
      {sheetUsed && (
        <Suspense fallback={null}>
          <ChatClientSheet
            picking={picking}
            onPick={setPicking}
            onUse={(chosen) => setChat(chosen)}
          />
        </Suspense>
      )}
    </section>
  );
}

function ChatPreview({
  chat,
  onChange,
  onRemove,
}: {
  chat: ChatState;
  onChange: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const count = chat.parsed.messages.length;
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-md bg-surface p-4">
      <span className="grid size-11 place-items-center rounded-md bg-confirmed-bg text-confirmed">
        <MessagesSquare aria-hidden="true" className="size-5" />
      </span>
      {/* The text keeps a sensible width; on a phone the buttons wrap below it instead of squeezing it. */}
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-medium">{t('home.chatTitle', { count })}</p>
        <p className="truncate text-sm text-text-muted">
          {t('home.chatClient', { name: chat.client })}
        </p>
      </div>
      <div className="flex gap-1.5">
        <Button size="sm" variant="secondary" onClick={onChange}>
          {t('home.changeClient')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onRemove} leading={<X className="size-4" />}>
          {t('home.removeChat')}
        </Button>
      </div>
    </div>
  );
}
