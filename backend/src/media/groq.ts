/**
 * Groq for media: Whisper for voice notes (segment timestamps), and a vision model that reads screenshots as
 * the fallback (it can't place bubbles, so its messages have no boxes).
 */
import { z } from 'zod';
import {
  classifyStatus,
  isAbortError,
  LlmError,
  parseJsonText,
  withTimeout,
} from '../llm/LlmAdapter';
import {
  HINGLISH_HINT,
  SCREENSHOT_PROMPT,
  type MediaAdapter,
  type ReadImageArgs,
  type ScreenshotReading,
  type TranscribeArgs,
  type Transcript,
} from './MediaAdapter';

export interface GroqMediaConfig {
  apiKey: string;
  baseUrl: string;
  /** Speech model (e.g. Whisper); unset means no transcription here. */
  transcribeModel?: string;
  /** Vision model; unset means no screenshot reading here. */
  visionModel?: string;
  fetch?: typeof fetch;
}

/** Whisper's verbose JSON: the parts we use. */
const WhisperSchema = z.object({
  language: z.string().optional(),
  duration: z.number().optional(),
  segments: z
    .array(
      z.object({
        start: z.number(),
        end: z.number(),
        text: z.string(),
        no_speech_prob: z.number().optional(),
      }),
    )
    .default([]),
  words: z.array(z.object({ word: z.string(), start: z.number(), end: z.number() })).optional(),
});

type Whisper = z.infer<typeof WhisperSchema>;

const DEVANAGARI = /[ऀ-ॿ]/;
/** Everyday Hinglish words: a "Latin script" version without any was translated, not transcribed. */
const HINGLISH_WORDS =
  /(?<![\p{L}])(?:hai|hain|hoon|hu|mein|main|ka|ki|ke|ko|se|chahiye|kar|karna|aur|toh|bhi|nahi|ek|ho|jaye|wala|jaisa|kuch|mujhe|humein)(?![\p{L}])/giu;

/** A sentence ends at its punctuation, at a long pause, or once it runs this long. */
const PAUSE_S = 1.2;
/** Past this a part closes at its next comma; past the hard limit, at the next word. */
const LONG_S = 8;
const LONGEST_S = 20;

/**
 * Whisper's segments can span a whole 30-second window; its word timings make one part per sentence, so a
 * quote plays from the sentence it is in. Parts Whisper thinks are probably not speech are left out.
 */
export function sentenceParts(whisper: Whisper) {
  const speech = whisper.segments.filter((s) => s.text.trim() && (s.no_speech_prob ?? 0) < 0.6);
  const inSpeech = (time: number) =>
    speech.some((s) => s.start - 0.05 <= time && time <= s.end + 0.05);
  // Word times can run past the end of the recording (the last words of a note): keep them inside it.
  const end = whisper.duration ?? whisper.segments.at(-1)?.end ?? Infinity;
  const words = (whisper.words ?? [])
    .map((w) => ({ ...w, start: Math.min(w.start, end), end: Math.min(w.end, end) }))
    .filter((w) => w.word.trim() && inSpeech(w.start));
  if (!words.length) {
    return speech.map((s) => ({
      startMs: Math.round(s.start * 1000),
      endMs: Math.round(s.end * 1000),
      text: s.text.trim(),
    }));
  }
  const parts: { startMs: number; endMs: number; text: string }[] = [];
  let current: typeof words = [];
  const close = () => {
    if (!current.length) return;
    parts.push({
      startMs: Math.round(current[0]!.start * 1000),
      endMs: Math.round(current.at(-1)!.end * 1000),
      text: current.map((w) => w.word.trim()).join(' '),
    });
    current = [];
  };
  words.forEach((word, i) => {
    current.push(word);
    const next = words[i + 1];
    if (
      /[.?!।]["')\]]*$/.test(word.word.trim()) ||
      (next && next.start - word.end > PAUSE_S) ||
      (word.end - current[0]!.start > LONG_S && /,$/.test(word.word.trim())) ||
      word.end - current[0]!.start > LONGEST_S
    ) {
      close();
    }
  });
  close();
  return parts;
}

const VisionSchema = z.object({
  messages: z
    .array(
      z.object({
        side: z.enum(['left', 'right']),
        text: z.string(),
        time: z.string().nullish(),
      }),
    )
    .default([]),
});

/** A file name with the extension Groq expects for the type. */
const EXTENSION: Record<string, string> = {
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'm4a',
  'audio/webm': 'webm',
  'video/webm': 'webm',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
};

export class GroqMedia implements MediaAdapter {
  readonly name = 'groq';
  private readonly fetchImpl: typeof fetch;
  readonly transcribe?: (args: TranscribeArgs) => Promise<Transcript>;
  readonly readImage?: (args: ReadImageArgs) => Promise<ScreenshotReading>;

  constructor(private readonly config: GroqMediaConfig) {
    this.fetchImpl = config.fetch ?? fetch;
    if (config.transcribeModel) this.transcribe = (args) => this.speech(args);
    if (config.visionModel) this.readImage = (args) => this.vision(args);
  }

  private url(path: string) {
    return `${this.config.baseUrl.replace(/\/+$/, '')}${path}`;
  }

  private async call(path: string, init: RequestInit, timeoutMs: number): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetchImpl(this.url(path), {
        ...init,
        headers: { ...init.headers, Authorization: `Bearer ${this.config.apiKey}` },
        signal: withTimeout(timeoutMs),
      });
    } catch (error) {
      if (isAbortError(error)) throw new LlmError('timeout', this.name, 'Groq request timed out');
      throw new LlmError('network', this.name, 'Groq request failed');
    }
    if (!response.ok) {
      // The status only: error bodies can echo what the model heard or read.
      throw new LlmError(
        classifyStatus(response.status),
        this.name,
        `Groq error ${response.status}`,
        response.status,
      );
    }
    return response.json();
  }

  /** One Whisper call; `language` forces the language it writes in. */
  private async whisper(args: TranscribeArgs, language?: string): Promise<Whisper> {
    const form = new FormData();
    const type = args.mimeType.split(';')[0]!.trim();
    form.append(
      'file',
      new Blob([new Uint8Array(args.audio)], { type }),
      `voice.${EXTENSION[type] ?? 'ogg'}`,
    );
    form.append('model', this.config.transcribeModel!);
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'segment');
    form.append('timestamp_granularities[]', 'word');
    // The hint only for the Latin-script retry: on audio that starts mid-sentence (a call's chunks), a hint
    // makes Whisper echo it instead of transcribing ("The client is a freelancer…").
    if (language) {
      form.append('prompt', HINGLISH_HINT);
      form.append('language', language);
    }
    form.append('temperature', '0');
    const parsed = WhisperSchema.safeParse(
      await this.call('/audio/transcriptions', { method: 'POST', body: form }, args.timeoutMs),
    );
    if (!parsed.success) {
      throw new LlmError('invalid_output', this.name, 'Unexpected transcription format');
    }
    return parsed.data;
  }

  /**
   * Hinglish arrives the way clients type it (Latin script). Left to guess, Whisper writes it half in
   * Devanagari and mishears names ("दिवारी"); then it's asked again with English as the language, which
   * gives Latin script. That can come back translated instead ("Something like Nykaa"): a version with none
   * of Hinglish's everyday words is refused, so Gemini (told never to translate) transcribes it instead.
   */
  private async speech(args: TranscribeArgs): Promise<Transcript> {
    let whisper = await this.whisper(args);
    const text = whisper.segments.map((s) => s.text).join(' ');
    if (DEVANAGARI.test(text)) {
      const latin = await this.whisper(args, 'en');
      const latinText = latin.segments.map((s) => s.text).join(' ');
      if ((latinText.match(HINGLISH_WORDS) ?? []).length < 2) {
        throw new LlmError(
          'invalid_output',
          this.name,
          'Whisper translated instead of transcribing',
        );
      }
      whisper = latin;
    }
    // Whisper fills silence with stock phrases; the parts it says are probably not speech are dropped.
    const segments = sentenceParts(whisper);
    const last = whisper.segments.at(-1)?.end ?? 0;
    return {
      segments,
      durationMs: Math.round((whisper.duration ?? last) * 1000),
      ...(whisper.language ? { language: whisper.language } : {}),
      provider: this.name,
    };
  }

  private async vision(args: ReadImageArgs): Promise<ScreenshotReading> {
    const body = {
      model: this.config.visionModel,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `${SCREENSHOT_PROMPT} Reply with JSON only: {"messages":[{"side":"left","text":"…","time":"4:05 pm"}]}.`,
            },
            {
              type: 'image_url',
              image_url: { url: `data:${args.mimeType};base64,${args.image.toString('base64')}` },
            },
          ],
        },
      ],
      temperature: 0,
      max_completion_tokens: 4000,
      response_format: { type: 'json_object' },
    };
    const completion = (await this.call(
      '/chat/completions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      args.timeoutMs,
    )) as { choices?: { message?: { content?: string | null } }[] };
    const text = completion.choices?.[0]?.message?.content;
    if (!text) throw new LlmError('invalid_output', this.name, 'Groq returned no content');
    const parsed = VisionSchema.safeParse(parseJsonText(text, this.name));
    if (!parsed.success) {
      throw new LlmError('invalid_output', this.name, 'Unexpected screenshot format');
    }
    return {
      messages: parsed.data.messages
        .filter((m) => m.text.trim())
        .map((m) => ({ side: m.side, text: m.text.trim(), ...(m.time ? { time: m.time } : {}) })),
      provider: this.name,
    };
  }
}
