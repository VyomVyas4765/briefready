import type { Analysis, Box, SourceMessage } from '@briefready/shared';
import { formatClock } from '@briefready/shared';
import { ChevronLeft, ChevronRight, Play, ScanSearch } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MediaRow } from '../../db/db';
import { getMedia } from '../../db/db';
import { cx } from '../../lib/cx';
import { useObjectUrls } from '../../lib/objectUrls';
import { IconButton } from '../ui/IconButton';

interface Moment {
  startMs?: number;
  image?: number;
  box?: Box;
  at: number;
}

const EVENT = 'briefready:media-moment';
/** The last request, so a panel that mounts a moment later (the phone's sheet) still shows it. */
let pending: Moment | null = null;

/** Plays a voice note from a message's moment, or outlines its bubble in its screenshot. */
export function showMoment(message: Pick<SourceMessage, 'startMs' | 'image' | 'box'>): void {
  if (message.startMs === undefined && message.image === undefined) return;
  pending = {
    ...(message.startMs !== undefined ? { startMs: message.startMs } : {}),
    ...(message.image !== undefined ? { image: message.image } : {}),
    ...(message.box ? { box: message.box } : {}),
    at: Date.now(),
  };
  window.dispatchEvent(new CustomEvent(EVENT, { detail: pending }));
}

/** The control beside a message: "0:12" plays from there; "Screenshot 2" shows its bubble. */
export function MomentButton({ message }: { message: SourceMessage }) {
  const { t } = useTranslation();
  if (message.startMs === undefined && message.image === undefined) return null;
  const audio = message.startMs !== undefined;
  const label = audio
    ? t('media.playFrom', { time: formatClock(message.startMs!) })
    : t('media.showBubble', { n: message.image! + 1 });
  return (
    <button
      type="button"
      onClick={() => showMoment(message)}
      aria-label={label}
      title={label}
      className="inline-flex min-h-7 items-center gap-1 rounded-full px-1.5 font-medium text-accent hover:bg-accent-soft"
    >
      {audio ? (
        <Play aria-hidden="true" className="size-3" />
      ) : (
        <ScanSearch aria-hidden="true" className="size-3" />
      )}
      {audio ? formatClock(message.startMs!) : message.image! + 1}
    </button>
  );
}

/**
 * The client's voice note (a player) or the screenshots, kept on this device, beside the transcript. Tapping
 * a quote or a message's time plays that moment, or outlines that bubble.
 */
export function MediaPanel({ analysis }: { analysis: Pick<Analysis, 'id' | 'input'> }) {
  const { t } = useTranslation();
  const [row, setRow] = useState<MediaRow | null | undefined>(undefined);
  const kind = analysis.input.media?.kind;
  useEffect(() => {
    if (!kind) return;
    let alive = true;
    // Samples ship their voice note with the app; the user's own files are on this device.
    const sample = /^sample-(.+)$/.exec(analysis.id)?.[1];
    const load: Promise<MediaRow | undefined> = sample
      ? fetch(`/samples/${encodeURIComponent(sample)}.ogg`)
          .then((r) => (r.ok ? r.blob() : undefined))
          .then((blob) =>
            blob
              ? {
                  id: analysis.id,
                  kind: 'audio',
                  files: [{ blob, type: 'audio/ogg', name: 'voice' }],
                }
              : undefined,
          )
      : getMedia(analysis.id);
    void load.catch(() => undefined).then((found) => alive && setRow(found ?? null));
    return () => {
      alive = false;
    };
  }, [analysis.id, kind]);

  if (!kind || row === undefined) return null;
  if (row === null) return <p className="text-xs text-text-muted">{t('media.notOnDevice')}</p>;
  return row.kind === 'audio' ? <VoicePlayer row={row} /> : <Screens row={row} />;
}

/** Listens for moments to show, and takes one that was asked for just before this mounted. */
function useMoments(onMoment: (moment: Moment) => void) {
  const handler = useRef(onMoment);
  useEffect(() => {
    handler.current = onMoment;
  });
  useEffect(() => {
    if (pending && Date.now() - pending.at < 5000) {
      const moment = pending;
      const frame = requestAnimationFrame(() => handler.current(moment));
      pending = null;
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, []);
  useEffect(() => {
    const listen = (event: Event) => handler.current((event as CustomEvent<Moment>).detail);
    window.addEventListener(EVENT, listen);
    return () => window.removeEventListener(EVENT, listen);
  }, []);
}

/** The row's files as URLs to play or show. */
function useRowUrls(row: MediaRow) {
  const blobs = useMemo(() => row.files.map((file) => file.blob), [row]);
  return useObjectUrls(blobs);
}

function VoicePlayer({ row }: { row: MediaRow }) {
  const { t } = useTranslation();
  const [url] = useRowUrls(row);
  const audio = useRef<HTMLAudioElement>(null);
  useMoments((moment) => {
    const player = audio.current;
    if (!player || moment.startMs === undefined) return;
    player.currentTime = moment.startMs / 1000;
    player.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    void player.play().catch(() => undefined);
  });
  return (
    <figure className="grid gap-1.5">
      <figcaption className="text-xs font-semibold text-text-muted">
        {t('media.voiceNote')}
      </figcaption>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption -- the transcript beside it is the caption */}
      <audio ref={audio} controls preload="metadata" src={url} className="w-full" />
    </figure>
  );
}

function Screens({ row }: { row: MediaRow }) {
  const { t } = useTranslation();
  const urls = useRowUrls(row);
  const [index, setIndex] = useState(0);
  const [mark, setMark] = useState<{ box: Box; key: number } | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  useMoments((moment) => {
    if (moment.image === undefined) return;
    setIndex(Math.min(moment.image, urls.length - 1));
    setMark(moment.box ? { box: moment.box, key: moment.at } : null);
    frame.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  const go = (step: number) => {
    setIndex((i) => Math.max(0, Math.min(urls.length - 1, i + step)));
    setMark(null);
  };
  return (
    <figure className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <figcaption className="text-xs font-semibold text-text-muted">
          {t('media.screenshots')}
          {urls.length > 1 && ` · ${t('media.of', { n: index + 1, total: urls.length })}`}
        </figcaption>
        {urls.length > 1 && (
          <span className="flex gap-1">
            <IconButton
              label={t('media.previous')}
              size="sm"
              icon={<ChevronLeft />}
              disabled={index === 0}
              onClick={() => go(-1)}
            />
            <IconButton
              label={t('media.next')}
              size="sm"
              icon={<ChevronRight />}
              disabled={index === urls.length - 1}
              onClick={() => go(1)}
            />
          </span>
        )}
      </div>
      <div
        ref={frame}
        className="relative mx-auto w-full max-w-72 overflow-hidden rounded-md bg-surface"
      >
        <img
          src={urls[index]}
          alt={t('media.screenshotAlt', { n: index + 1 })}
          className="block w-full"
        />
        {mark && (
          <span
            key={mark.key}
            aria-hidden="true"
            className={cx(
              'pointer-events-none absolute rounded-md ring-3 ring-accent',
              'animate-[pulse-ring_0.6s_ease-out_2] bg-accent/10',
            )}
            style={{
              top: `${mark.box[0] / 10}%`,
              left: `${mark.box[1] / 10}%`,
              height: `${(mark.box[2] - mark.box[0]) / 10}%`,
              width: `${(mark.box[3] - mark.box[1]) / 10}%`,
            }}
          />
        )}
      </div>
    </figure>
  );
}
