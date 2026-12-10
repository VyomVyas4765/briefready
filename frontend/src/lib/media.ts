import type { ReadScreenshotResponse, TranscribeResponse } from '@briefready/shared';
import {
  AUDIO_TYPES,
  IMAGE_TYPES,
  MEDIA_LIMITS,
  ReadScreenshotResponseSchema,
  TranscribeResponseSchema,
} from '@briefready/shared';
import { useEffect, useRef, useState } from 'react';
import { apiUrl } from './api-url';

/** File types by extension, for files the browser can't name (WhatsApp's .opus often has no type). */
const BY_EXTENSION: Record<string, string> = {
  opus: 'audio/ogg',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  webm: 'audio/webm',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

/** The file's type as the API accepts it, or undefined if it isn't a voice note or a screenshot. */
export function mediaTypeOf(file: Pick<File, 'name' | 'type'>): string | undefined {
  const type = file.type.split(';')[0]!.trim().toLowerCase();
  const known = [...AUDIO_TYPES, ...IMAGE_TYPES] as readonly string[];
  if (known.includes(type)) return type === 'video/webm' ? 'audio/webm' : type;
  return BY_EXTENSION[file.name.split('.').pop()?.toLowerCase() ?? ''];
}

export type MediaKind = 'audio' | 'images';

export interface PickedMedia {
  kind: MediaKind;
  files: { blob: Blob; type: string; name: string }[];
}

export type MediaProblem = 'mixed' | 'unsupported' | 'too_big' | 'too_many' | 'empty';

/** Sorts the chosen files into one voice note or a set of screenshots, or says what's wrong. */
export function pickMedia(files: readonly File[]): PickedMedia | MediaProblem {
  if (!files.length) return 'empty';
  const typed = files.map((file) => ({ file, type: mediaTypeOf(file) }));
  if (typed.some((f) => !f.type)) return 'unsupported';
  const audio = typed.filter((f) => f.type!.startsWith('audio/'));
  if (audio.length && audio.length !== typed.length) return 'mixed';
  if (audio.length > 1) return 'too_many';
  if (!audio.length && typed.length > MEDIA_LIMITS.images) return 'too_many';
  const limit = audio.length ? MEDIA_LIMITS.audioBytes : MEDIA_LIMITS.imageBytes;
  if (typed.some((f) => f.file.size > limit)) return 'too_big';
  return {
    kind: audio.length ? 'audio' : 'images',
    files: typed.map((f) => ({ blob: f.file, type: f.type!, name: f.file.name })),
  };
}

export type MediaFailure = 'busy' | 'failed' | 'unavailable' | 'too_big' | 'offline';

async function post<T>(
  path: string,
  blob: Blob,
  type: string,
  parse: (body: unknown) => T | undefined,
  signal?: AbortSignal,
): Promise<T | MediaFailure> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': type, Accept: 'application/json' },
      body: blob,
      ...(signal ? { signal } : {}),
    });
  } catch {
    return navigator.onLine ? 'failed' : 'offline';
  }
  if (response.status === 413) return 'too_big';
  if (response.status === 429) return 'busy';
  if (response.status === 503) return 'unavailable';
  if (!response.ok) return 'failed';
  return parse(await response.json().catch(() => undefined)) ?? 'failed';
}

/** Sends a voice note to be transcribed (only after the user agreed). */
export function transcribe(
  blob: Blob,
  type: string,
  signal?: AbortSignal,
  options: { call?: boolean } = {},
): Promise<TranscribeResponse | MediaFailure> {
  return post(
    options.call ? '/api/transcribe?call=1' : '/api/transcribe',
    blob,
    type,
    (body) => TranscribeResponseSchema.safeParse(body).data,
    signal,
  );
}

/** Sends one screenshot to be read (only after the user agreed). */
export function readScreenshot(
  blob: Blob,
  type: string,
  signal?: AbortSignal,
): Promise<ReadScreenshotResponse | MediaFailure> {
  return post(
    '/api/read-screenshot',
    blob,
    type,
    (body) => ReadScreenshotResponseSchema.safeParse(body).data,
    signal,
  );
}

/** The audio format this browser records in, if it can record at all. */
function recordingType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(
    (type) => MediaRecorder.isTypeSupported(type),
  );
}

export const canRecord = () =>
  typeof navigator !== 'undefined' &&
  Boolean(navigator.mediaDevices?.getUserMedia) &&
  recordingType() !== undefined;

/** Longest recording, so it stays well inside the upload limit. */
export const MAX_RECORDING_MS = 5 * 60 * 1000;

export type RecorderState =
  | { state: 'idle' }
  | { state: 'recording'; startedAt: number }
  | { state: 'denied' }
  | { state: 'done'; blob: Blob; type: string; durationMs: number };

/** Records a voice note with the microphone; the recording stays on the device until the user sends it. */
export function useRecorder() {
  const [status, setStatus] = useState<RecorderState>({ state: 'idle' });
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const stop = () => {
    window.clearTimeout(timer.current);
    if (recorder.current?.state === 'recording') recorder.current.stop();
  };
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      const current = recorder.current;
      if (current?.state === 'recording') current.stop();
      current?.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  /** Starts recording; `onDone` gets the voice note once it stops. */
  const start = async (onDone?: (recording: Extract<RecorderState, { state: 'done' }>) => void) => {
    const type = recordingType();
    if (!type) return;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setStatus({ state: 'denied' });
      return;
    }
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    const media = new MediaRecorder(stream, { mimeType: type });
    media.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    media.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      const clean = type.split(';')[0]!;
      const done = {
        state: 'done' as const,
        blob: new Blob(chunks, { type: clean }),
        type: clean,
        durationMs: Date.now() - startedAt,
      };
      setStatus(done);
      onDone?.(done);
    };
    recorder.current = media;
    media.start(1000);
    setStatus({ state: 'recording', startedAt });
    timer.current = window.setTimeout(stop, MAX_RECORDING_MS);
  };

  return { status, start, stop, reset: () => setStatus({ state: 'idle' }) };
}
