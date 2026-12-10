/**
 * Speech and image reading, behind one small interface like the text AI (`llm/LlmAdapter.ts`), so providers
 * can be swapped or mocked. Media is passed through in memory only: never stored, never logged.
 */
import type { ScreenshotMessage, TranscriptSegment } from '@briefready/shared';
import { LlmError } from '../llm/LlmAdapter';

export interface TranscribeArgs {
  audio: Buffer;
  mimeType: string;
  timeoutMs: number;
}

export interface Transcript {
  segments: TranscriptSegment[];
  durationMs: number;
  language?: string;
  provider: string;
}

export interface ReadImageArgs {
  image: Buffer;
  mimeType: string;
  timeoutMs: number;
}

export interface ScreenshotReading {
  messages: ScreenshotMessage[];
  provider: string;
}

export interface MediaAdapter {
  readonly name: string;
  /** Undefined when this provider has no speech model configured. */
  transcribe?(args: TranscribeArgs): Promise<Transcript>;
  /** Undefined when this provider has no vision model configured. */
  readImage?(args: ReadImageArgs): Promise<ScreenshotReading>;
}

/**
 * Asks for the reading of how speech usually arrives from Indian clients: Hinglish, written in Latin script,
 * the way they'd type it. (A hint only; the model still writes what it hears.)
 */
export const HINGLISH_HINT =
  'A voice note from a client to a freelancer about a project, often in Hinglish: "Hi bhaiya, mujhe apni ' +
  'bakery ke liye ek website chahiye, budget 20k hai, Diwali se pehle ho jaye toh best." Website, app, logo, ' +
  'Instagram, budget, deadline.';

/** The instruction for reading a chat screenshot. */
export const SCREENSHOT_PROMPT =
  'This is a screenshot of a chat (usually WhatsApp). List every message bubble from top to bottom. For each: ' +
  '"side" is "left" or "right" (which side of the screen the bubble is on), "text" is the message exactly as ' +
  'written (keep the language and spelling; no translation), and "time" is the time printed in the bubble if ' +
  'there is one. Skip the header, date dividers, system notices and the typing bar. Never add words that are ' +
  'not in the image. If there are no chat bubbles, return an empty list.';

/** Tries each provider that can do the job, in order; the last error is thrown if all fail. */
export class MediaChain {
  constructor(private readonly providers: readonly MediaAdapter[]) {}

  get canTranscribe(): boolean {
    return this.providers.some((provider) => provider.transcribe);
  }

  get canReadImages(): boolean {
    return this.providers.some((provider) => provider.readImage);
  }

  async transcribe(args: TranscribeArgs): Promise<Transcript> {
    return this.first('speech', (provider) => provider.transcribe?.bind(provider), args);
  }

  async readImage(args: ReadImageArgs): Promise<ScreenshotReading> {
    return this.first('vision', (provider) => provider.readImage?.bind(provider), args);
  }

  private async first<A, R>(
    job: string,
    pick: (provider: MediaAdapter) => ((args: A) => Promise<R>) | undefined,
    args: A,
  ): Promise<R> {
    let last: unknown = new LlmError('unsupported', 'media', `No provider for ${job}`);
    for (const provider of this.providers) {
      const run = pick(provider);
      if (!run) continue;
      try {
        return await run(args);
      } catch (error) {
        last = error;
      }
    }
    throw last;
  }
}
