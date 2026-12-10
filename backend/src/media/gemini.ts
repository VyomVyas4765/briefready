/**
 * Gemini for media: reads chat screenshots with a box for every bubble (its native [ymin, xmin, ymax, xmax]
 * in 0–1000), and transcribes voice notes when Groq can't.
 */
import { ApiError, GoogleGenAI, ThinkingLevel } from '@google/genai';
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

export interface GeminiMediaConfig {
  apiKey: string;
  /** A model that takes audio and images. */
  model: string;
}

const VISION_SCHEMA = {
  type: 'object',
  properties: {
    messages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          side: { type: 'string', enum: ['left', 'right'] },
          text: { type: 'string' },
          time: { type: 'string' },
          box_2d: { type: 'array', items: { type: 'number' } },
        },
        required: ['side', 'text', 'box_2d'],
      },
    },
  },
  required: ['messages'],
};

const VisionSchema = z.object({
  messages: z.array(
    z.object({
      side: z.enum(['left', 'right']),
      text: z.string(),
      time: z.string().nullish(),
      box_2d: z.array(z.number()).nullish(),
    }),
  ),
});

const SPEECH_SCHEMA = {
  type: 'object',
  properties: {
    language: { type: 'string' },
    segments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'number', description: 'Seconds from the start' },
          end: { type: 'number', description: 'Seconds from the start' },
          text: { type: 'string' },
        },
        required: ['start', 'end', 'text'],
      },
    },
  },
  required: ['segments'],
};

const SpeechSchema = z.object({
  language: z.string().nullish(),
  segments: z.array(z.object({ start: z.number(), end: z.number(), text: z.string() })),
});

/** A box the model gave, as [top, left, bottom, right] within 0–1000, or nothing if it makes no sense. */
function toBox(values: readonly number[] | null | undefined) {
  if (!values || values.length !== 4) return undefined;
  const [a, b, c, d] = values.map((v) => Math.max(0, Math.min(1000, Math.round(v)))) as [
    number,
    number,
    number,
    number,
  ];
  const box: [number, number, number, number] = [
    Math.min(a, c),
    Math.min(b, d),
    Math.max(a, c),
    Math.max(b, d),
  ];
  return box[2] - box[0] >= 5 && box[3] - box[1] >= 5 ? box : undefined;
}

export class GeminiMedia implements MediaAdapter {
  readonly name = 'gemini';
  private readonly client: GoogleGenAI;

  constructor(private readonly config: GeminiMediaConfig) {
    this.client = new GoogleGenAI({ apiKey: config.apiKey });
  }

  private toError(error: unknown): LlmError {
    if (error instanceof LlmError) return error;
    if (isAbortError(error)) return new LlmError('timeout', this.name, 'Gemini request timed out');
    if (error instanceof ApiError) {
      return new LlmError(
        classifyStatus(error.status),
        this.name,
        `Gemini error ${error.status}`,
        error.status,
      );
    }
    return new LlmError('network', this.name, 'Gemini request failed');
  }

  private async json(
    media: { data: Buffer; mimeType: string },
    prompt: string,
    schema: object,
    timeoutMs: number,
  ): Promise<unknown> {
    try {
      const response = await this.client.models.generateContent({
        model: this.config.model,
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: media.mimeType, data: media.data.toString('base64') } },
              { text: prompt },
            ],
          },
        ],
        config: {
          temperature: 0,
          maxOutputTokens: 8000,
          responseMimeType: 'application/json',
          responseJsonSchema: schema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          abortSignal: withTimeout(timeoutMs),
        },
      });
      const text = response.text;
      if (!text) throw new LlmError('invalid_output', this.name, 'Gemini returned no text');
      return parseJsonText(text, this.name);
    } catch (error) {
      throw this.toError(error);
    }
  }

  async readImage(args: ReadImageArgs): Promise<ScreenshotReading> {
    const parsed = VisionSchema.safeParse(
      await this.json(
        { data: args.image, mimeType: args.mimeType },
        `${SCREENSHOT_PROMPT} "box_2d" is the bubble's box as [ymin, xmin, ymax, xmax], each 0–1000.`,
        VISION_SCHEMA,
        args.timeoutMs,
      ),
    );
    if (!parsed.success) {
      throw new LlmError('invalid_output', this.name, 'Unexpected screenshot format');
    }
    return {
      messages: parsed.data.messages
        .filter((m) => m.text.trim())
        .map((m) => {
          const box = toBox(m.box_2d);
          return {
            side: m.side,
            text: m.text.trim(),
            ...(m.time ? { time: m.time } : {}),
            ...(box ? { box } : {}),
          };
        }),
      provider: this.name,
    };
  }

  async transcribe(args: TranscribeArgs): Promise<Transcript> {
    const mimeType = args.mimeType.split(';')[0]!.trim();
    const parsed = SpeechSchema.safeParse(
      await this.json(
        { data: args.audio, mimeType },
        'Transcribe this voice note word for word, in the language and script it is spoken in (Hinglish in ' +
          'Latin script, the way people type it). Split it into short parts at natural pauses, each with its ' +
          `start and end in seconds. Never add words that weren't said. Context: ${HINGLISH_HINT}`,
        SPEECH_SCHEMA,
        args.timeoutMs,
      ),
    );
    if (!parsed.success) {
      throw new LlmError('invalid_output', this.name, 'Unexpected transcription format');
    }
    const segments = parsed.data.segments
      .filter((s) => s.text.trim())
      .map((s) => ({
        startMs: Math.max(0, Math.round(s.start * 1000)),
        endMs: Math.max(0, Math.round(Math.max(s.end, s.start) * 1000)),
        text: s.text.trim(),
      }));
    return {
      segments,
      durationMs: segments.at(-1)?.endMs ?? 0,
      ...(parsed.data.language ? { language: parsed.data.language } : {}),
      provider: this.name,
    };
  }
}
