/**
 * Voice notes and screenshots: what the API returns. The media itself is never stored by the server; the
 * text comes back to the browser, which masks it before anything is analysed.
 */
import { z } from 'zod';
import { BoxSchema } from './analysis';

export const AUDIO_TYPES = [
  'audio/ogg',
  'audio/opus',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'video/webm',
] as const;
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

/** Upload limits (bytes). */
export const MEDIA_LIMITS = {
  audioBytes: 15 * 1024 * 1024,
  imageBytes: 6 * 1024 * 1024,
  images: 10,
} as const;

const ms = z.number().int().nonnegative();

export const TranscriptSegmentSchema = z.object({
  startMs: ms,
  endMs: ms,
  text: z.string(),
});

export const TranscribeResponseSchema = z.object({
  segments: z.array(TranscriptSegmentSchema),
  durationMs: ms,
  /** The language the speech model heard, when it says. */
  language: z.string().optional(),
  provider: z.string(),
});

/** One chat bubble read from a screenshot. */
export const ScreenshotMessageSchema = z.object({
  /** Left bubbles are the other person; right ones the phone's owner. */
  side: z.enum(['left', 'right']),
  text: z.string(),
  /** The time printed on the bubble, if any ("4:05 pm"). */
  time: z.string().optional(),
  /** Missing when the fallback model couldn't place it. */
  box: BoxSchema.optional(),
});

export const ReadScreenshotResponseSchema = z.object({
  messages: z.array(ScreenshotMessageSchema),
  provider: z.string(),
});
