/**
 * Recording a live call: the microphone, optionally mixed with a call playing in another browser tab. One
 * recorder keeps the whole call (kept on this device for playback); a second one is restarted every chunk,
 * so each chunk is a complete audio file the server can transcribe on its own.
 */

/** Chunk length (a test can shorten it with localStorage "briefready:call-chunk-ms"). */
export function chunkMs(): number {
  const override = Number(globalThis.localStorage?.getItem('briefready:call-chunk-ms'));
  return override >= 1000 && override <= 30_000 ? override : 10_000;
}

const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

export const canCall = () =>
  typeof MediaRecorder !== 'undefined' &&
  Boolean(navigator.mediaDevices?.getUserMedia) &&
  TYPES.some((type) => MediaRecorder.isTypeSupported(type));

/** Capturing another tab's sound needs Chrome or Edge on a computer. */
export const canCaptureTab = () =>
  typeof navigator !== 'undefined' &&
  Boolean(navigator.mediaDevices?.getDisplayMedia) &&
  !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

export interface Chunk {
  index: number;
  /** When it began, from the start of the call. */
  startMs: number;
  blob: Blob;
  type: string;
}

export interface CallSession {
  /** Stops everything; resolves with the whole call's recording. */
  stop: () => Promise<{ blob: Blob; type: string; durationMs: number }>;
  startedAt: number;
}

export type CallStartFailure = 'denied' | 'no_tab_audio' | 'unsupported';

/** Starts recording. `onChunk` gets each finished chunk; nothing is sent anywhere from here. */
export async function startCall(options: {
  withTab: boolean;
  onChunk: (chunk: Chunk) => void;
}): Promise<CallSession | CallStartFailure> {
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) return 'unsupported';
  let mic: MediaStream;
  try {
    mic = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch {
    return 'denied';
  }
  const tracks: MediaStreamTrack[] = [...mic.getTracks()];
  let stream = mic;
  let context: AudioContext | undefined;
  if (options.withTab) {
    let tab: MediaStream;
    try {
      // Chrome only shares a tab's sound together with its picture; the picture is dropped at once.
      tab = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    } catch {
      tracks.forEach((track) => track.stop());
      return 'denied';
    }
    tab.getVideoTracks().forEach((track) => track.stop());
    tracks.push(...tab.getTracks());
    if (!tab.getAudioTracks().length) {
      tracks.forEach((track) => track.stop());
      return 'no_tab_audio';
    }
    context = new AudioContext();
    const out = context.createMediaStreamDestination();
    context.createMediaStreamSource(mic).connect(out);
    context.createMediaStreamSource(new MediaStream(tab.getAudioTracks())).connect(out);
    stream = out.stream;
  }

  const startedAt = Date.now();
  const clean = type.split(';')[0]!;
  // The whole call, for playback afterwards.
  const whole: Blob[] = [];
  const full = new MediaRecorder(stream, { mimeType: type });
  full.ondataavailable = (event) => event.data.size && whole.push(event.data);
  full.start(5000);

  // Chunks: a fresh recorder each time, so every chunk is a whole file.
  let running = true;
  let index = 0;
  let current: MediaRecorder | null = null;
  let timer: number | undefined;
  const next = () => {
    if (!running) return;
    const recorder = new MediaRecorder(stream, { mimeType: type });
    const parts: Blob[] = [];
    const chunk = { index: index++, startMs: Date.now() - startedAt };
    recorder.ondataavailable = (event) => event.data.size && parts.push(event.data);
    recorder.onstop = () => {
      if (parts.length)
        options.onChunk({ ...chunk, blob: new Blob(parts, { type: clean }), type: clean });
      next();
    };
    recorder.start();
    current = recorder;
    timer = window.setTimeout(() => recorder.state === 'recording' && recorder.stop(), chunkMs());
  };
  next();

  return {
    startedAt,
    stop: () =>
      new Promise((resolve) => {
        running = false;
        window.clearTimeout(timer);
        // The last, short chunk is still transcribed.
        if (current?.state === 'recording') current.stop();
        full.onstop = () => {
          tracks.forEach((track) => track.stop());
          void context?.close();
          resolve({
            blob: new Blob(whole, { type: clean }),
            type: clean,
            durationMs: Date.now() - startedAt,
          });
        };
        full.stop();
      }),
  };
}
