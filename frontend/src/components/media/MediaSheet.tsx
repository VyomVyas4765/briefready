import type { AnalysisInput, ScreenshotMessage } from '@briefready/shared';
import { formatClock, prepareScreenshotInput, prepareVoiceInput } from '@briefready/shared';
import { ExternalLink, FileAudio, ImagePlus, Mic, Square } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isEmbedded } from '../../lib/embed';
import type { MediaFailure, MediaProblem, PickedMedia } from '../../lib/media';
import { canRecord, pickMedia, readScreenshot, transcribe, useRecorder } from '../../lib/media';
import { useObjectUrls } from '../../lib/objectUrls';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Spinner } from '../ui/Spinner';
import { Banner } from '../ui/States';
import '../../i18n/extra';

const ACCEPT = 'audio/*,image/png,image/jpeg,image/webp,.opus,.ogg,.m4a,.mp3,.wav,.webm';

type Step =
  | { step: 'choose'; problem?: MediaProblem | 'denied' }
  | { step: 'consent'; media: PickedMedia; durationMs?: number }
  | { step: 'working'; media: PickedMedia; done: number }
  | { step: 'failed'; media: PickedMedia; failure: MediaFailure | 'nothing' };

/**
 * Voice notes and screenshots (Home): choose, drop or record; then the consent step (nothing leaves the
 * device before the user agrees); then the text comes back, is masked here, and is analysed as a chat.
 */
export function MediaSheet({
  open,
  onOpenChange,
  dropped,
  onReady,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Files dropped on Home's card (the sheet is remounted for each drop). */
  dropped: File[] | null;
  /** The masked input, and the files to keep on this device with the brief. */
  onReady: (input: AnalysisInput, media: PickedMedia) => void;
}) {
  const { t } = useTranslation();
  const [state, setState] = useState<Step>(() => stepFor(dropped ?? []));
  const [clientSide, setClientSide] = useState<'left' | 'right'>('left');
  const recorder = useRecorder();
  const fileInput = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);

  const choose = (files: File[]) => setState(stepFor(files));
  const recording = recorder.status;
  // A finished recording goes straight to the consent step.
  const record = () =>
    void recorder.start((done) =>
      setState({
        step: 'consent',
        media: { kind: 'audio', files: [{ blob: done.blob, type: done.type, name: 'recording' }] },
        durationMs: done.durationMs,
      }),
    );

  const close = (next: boolean) => {
    if (next) return onOpenChange(true);
    abort.current?.abort();
    recorder.stop();
    recorder.reset();
    setState({ step: 'choose' });
    onOpenChange(false);
  };

  const send = async (media: PickedMedia) => {
    const controller = new AbortController();
    abort.current = controller;
    setState({ step: 'working', media, done: 0 });
    if (media.kind === 'audio') {
      const file = media.files[0]!;
      const result = await transcribe(file.blob, file.type, controller.signal);
      if (controller.signal.aborted) return;
      if (typeof result === 'string') return setState({ step: 'failed', media, failure: result });
      if (!result.segments.length) return setState({ step: 'failed', media, failure: 'nothing' });
      onReady(prepareVoiceInput(result.segments, result.durationMs), media);
      return;
    }
    const images: ScreenshotMessage[][] = [];
    for (const [index, file] of media.files.entries()) {
      const result = await readScreenshot(file.blob, file.type, controller.signal);
      if (controller.signal.aborted) return;
      if (typeof result === 'string') return setState({ step: 'failed', media, failure: result });
      images.push(result.messages);
      setState({ step: 'working', media, done: index + 1 });
    }
    if (!images.some((messages) => messages.length)) {
      return setState({ step: 'failed', media, failure: 'nothing' });
    }
    onReady(prepareScreenshotInput(images, { clientSide }), media);
  };

  const footer =
    state.step === 'consent' ? (
      <>
        <Button variant="secondary" onClick={() => setState({ step: 'choose' })}>
          {t('ui.cancel')}
        </Button>
        <Button onClick={() => void send(state.media)}>{t('media.send')}</Button>
      </>
    ) : state.step === 'failed' ? (
      <>
        <Button variant="secondary" onClick={() => close(false)}>
          {t('media.pasteInstead')}
        </Button>
        {state.failure !== 'nothing' && (
          <Button onClick={() => void send(state.media)}>{t('media.retry')}</Button>
        )}
      </>
    ) : undefined;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={close}
      title={state.step === 'consent' ? t('media.consentTitle') : t('media.title')}
      description={state.step === 'choose' ? t('media.body') : undefined}
      {...(footer ? { footer } : {})}
    >
      <div className="grid gap-4 pb-2">
        {state.step === 'choose' && (
          <>
            <div
              className="grid gap-3 rounded-md border-2 border-dashed border-border-strong p-5 text-center"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                choose([...e.dataTransfer.files]);
              }}
            >
              <input
                ref={fileInput}
                type="file"
                multiple
                accept={ACCEPT}
                className="sr-only"
                aria-label={t('media.choose')}
                onChange={(e) => {
                  choose([...(e.currentTarget.files ?? [])]);
                  e.currentTarget.value = '';
                }}
              />
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  leading={<ImagePlus className="size-4" />}
                  onClick={() => fileInput.current?.click()}
                >
                  {t('media.choose')}
                </Button>
                {/* The extension's side panel can't ask for the microphone: recording opens in a tab. */}
                {isEmbedded() ? (
                  <Button asChild variant="secondary">
                    <a href="/app?media=1" target="_blank" rel="noopener">
                      <Mic aria-hidden="true" className="size-4" />
                      {t('media.recordInTab')}
                      <ExternalLink aria-hidden="true" className="size-4 text-text-muted" />
                    </a>
                  </Button>
                ) : (
                  canRecord() &&
                  (recording.state === 'recording' ? (
                    <Button
                      variant="danger"
                      leading={<Square className="size-4" />}
                      onClick={recorder.stop}
                    >
                      <RecordingTime startedAt={recording.startedAt} />
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      leading={<Mic className="size-4" />}
                      onClick={record}
                    >
                      {t('media.record')}
                    </Button>
                  ))
                )}
              </div>
              <p className="text-sm text-text-muted">{t('media.chooseHint')}</p>
            </div>
            {(state.problem || recording.state === 'denied') && (
              <Banner tone="warning">
                {t(`media.problem.${recording.state === 'denied' ? 'denied' : state.problem}`)}
              </Banner>
            )}
          </>
        )}

        {state.step === 'consent' && (
          <>
            <MediaPreview
              media={state.media}
              {...(state.durationMs ? { durationMs: state.durationMs } : {})}
            />
            {state.media.kind === 'images' && (
              <div className="grid gap-1.5">
                <p className="text-sm font-medium">{t('media.clientSide')}</p>
                <SegmentedControl
                  label={t('media.clientSide')}
                  value={clientSide}
                  onChange={setClientSide}
                  segments={[
                    { value: 'left', label: t('media.left') },
                    { value: 'right', label: t('media.right') },
                  ]}
                />
              </div>
            )}
            <div className="grid gap-2 rounded-md bg-surface p-4 text-sm">
              <p>
                {t(state.media.kind === 'audio' ? 'media.consentAudio' : 'media.consentImages')}
              </p>
              <p className="text-text-muted">{t('media.consentAfter')}</p>
            </div>
          </>
        )}

        {state.step === 'working' && (
          <p role="status" className="inline-flex items-center gap-2.5 py-6 text-text-muted">
            <Spinner className="size-5" />
            {state.media.kind === 'audio'
              ? t('media.transcribing')
              : t('media.reading', {
                  n: Math.min(state.done + 1, state.media.files.length),
                  total: state.media.files.length,
                })}
          </p>
        )}

        {state.step === 'failed' && (
          <Banner tone="warning">
            {state.failure === 'nothing'
              ? t(state.media.kind === 'audio' ? 'media.nothingHeard' : 'media.nothingRead')
              : t(`media.failure.${state.failure}`)}
          </Banner>
        )}
      </div>
    </ResponsiveSheet>
  );
}

/** Where the sheet starts: the consent step for files that can be read, else the choice (with the problem). */
function stepFor(files: File[]): Step {
  if (!files.length) return { step: 'choose' };
  const picked = pickMedia(files);
  return typeof picked === 'string'
    ? { step: 'choose', problem: picked }
    : { step: 'consent', media: picked };
}

function RecordingTime({ startedAt }: { startedAt: number }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, []);
  return <>{t('media.stop', { time: formatClock(Math.max(0, now - startedAt)) })}</>;
}

/** What is about to be sent: the voice note (with a player) or the screenshots. */
function MediaPreview({ media, durationMs }: { media: PickedMedia; durationMs?: number }) {
  const { t } = useTranslation();
  const blobs = useMemo(() => media.files.map((file) => file.blob), [media]);
  const urls = useObjectUrls(blobs);
  if (media.kind === 'audio') {
    return (
      <div className="grid gap-2 rounded-md bg-surface p-4">
        <p className="flex items-center gap-2 font-medium">
          <FileAudio aria-hidden="true" className="size-4 text-text-muted" />
          {media.files[0]!.name === 'recording'
            ? t('media.yourRecording', { time: formatClock(durationMs ?? 0) })
            : media.files[0]!.name}
        </p>
        {/* eslint-disable-next-line jsx-a11y/media-has-caption -- the transcript is the caption, made next */}
        <audio controls src={urls[0]} className="w-full" />
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {urls.map((url, index) => (
        <li key={url} className="overflow-hidden rounded-md bg-surface">
          <img
            src={url}
            alt={t('media.screenshotAlt', { n: index + 1 })}
            className="aspect-[9/16] w-full object-cover object-top"
          />
        </li>
      ))}
    </ul>
  );
}
