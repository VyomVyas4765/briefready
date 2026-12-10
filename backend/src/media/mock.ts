/** A deterministic stand-in for speech and image reading (tests, CI, the end-to-end suite). */
import { LlmError } from '../llm/LlmAdapter';
import type {
  MediaAdapter,
  ReadImageArgs,
  ScreenshotReading,
  TranscribeArgs,
  Transcript,
} from './MediaAdapter';

/** A fictional client's voice note, as a speech model would return it. */
export const MOCK_TRANSCRIPT = [
  {
    startMs: 0,
    endMs: 5400,
    text: 'Hi bhaiya, main Indore mein ek chhoti si bakery chalati hoon.',
  },
  {
    startMs: 5400,
    endMs: 12_800,
    text: 'Mujhe ek website chahiye jisme menu ho aur log online cake order kar sakein.',
  },
  { startMs: 12_800, endMs: 17_600, text: 'Budget around 20-25k hai, thoda adjust ho sakta hai.' },
  { startMs: 17_600, endMs: 21_000, text: 'Agle hafte tak ho jaye toh best.' },
];

/** Bubbles a vision model would read from a chat screenshot (left: the client). */
export const MOCK_SCREENSHOT = [
  {
    side: 'left' as const,
    text: 'Hi! I need a logo for my new cafe in Pune',
    time: '10:02 am',
    box: [118, 36, 196, 640] as [number, number, number, number],
  },
  {
    side: 'right' as const,
    text: 'Sure! Any style in mind?',
    time: '10:05 am',
    box: [214, 420, 268, 964] as [number, number, number, number],
  },
  {
    side: 'left' as const,
    text: 'Something modern and premium. Budget is around 5k.',
    time: '10:07 am',
    box: [286, 36, 392, 700] as [number, number, number, number],
  },
  {
    side: 'left' as const,
    text: 'Need it by next Friday',
    time: '10:08 am',
    box: [404, 36, 452, 520] as [number, number, number, number],
  },
];

export class MockMedia implements MediaAdapter {
  readonly name: string;
  constructor(private readonly options: { fail?: boolean; name?: string; boxes?: boolean } = {}) {
    this.name = options.name ?? 'mock';
  }

  async transcribe(_args: TranscribeArgs): Promise<Transcript> {
    if (this.options.fail) throw new LlmError('server', this.name, 'Mock failure');
    return {
      segments: MOCK_TRANSCRIPT,
      durationMs: 21_000,
      language: 'hindi',
      provider: this.name,
    };
  }

  async readImage(_args: ReadImageArgs): Promise<ScreenshotReading> {
    if (this.options.fail) throw new LlmError('server', this.name, 'Mock failure');
    const boxes = this.options.boxes ?? true;
    return {
      messages: MOCK_SCREENSHOT.map(({ box, ...m }) => (boxes ? { ...m, box } : m)),
      provider: this.name,
    };
  }
}
