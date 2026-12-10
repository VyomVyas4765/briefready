/**
 * Voice notes and screenshots: the browser sends the file (only after the user agreed), the API returns the
 * words, and the browser masks them before any analysis. Files are read in memory and dropped: never stored,
 * never logged, never cached.
 *
 *   POST /api/transcribe        body: the audio file (≤ 15 MB)  → TranscribeResponse
 *                               (?call=1: a live call's 10-second chunk, with its own rate limit)
 *   POST /api/read-screenshot   body: one image (≤ 6 MB)        → ReadScreenshotResponse
 */
import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  AUDIO_TYPES,
  IMAGE_TYPES,
  MEDIA_LIMITS,
  type ReadScreenshotResponse,
  type TranscribeResponse,
} from '@briefready/shared';
import type { Env } from '../env';
import { LlmError } from '../llm/LlmAdapter';
import type { Logger } from '../logger';
import type { Media } from '../media';

const TIMEOUT_MS = { speech: 60_000, image: 45_000 };

export function mediaRouter(env: Env, logger: Logger, media: Media): Router {
  const router = Router();
  const isCall = (req: express.Request) => req.query.call === '1';
  const limit = (perHour: number, skip: (req: express.Request) => boolean, message: string) =>
    rateLimit({
      windowMs: 60 * 60 * 1000,
      limit: perHour,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      skip,
      handler: (_req, res, _next, options) => {
        res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
        res.status(429).json({ error: 'rate_limited', message });
      },
    });
  const limiter = limit(
    env.RATE_LIMIT_MEDIA_PER_HOUR,
    isCall,
    'Too many voice notes or screenshots for now. Try again later, or paste the text.',
  );
  // A live call sends a short chunk every 10 seconds: its own, larger allowance.
  const callLimiter = limit(
    env.RATE_LIMIT_CALL_CHUNKS_PER_HOUR,
    (req) => !isCall(req),
    'Too many call minutes for now. Try again later.',
  );

  /** The body as a file of one of `types`, or a reply saying why not. */
  const fileOf = (req: express.Request, res: express.Response, types: readonly string[]) => {
    const type = (req.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (!types.includes(type)) {
      res.status(415).json({
        error: 'unsupported_type',
        message:
          "That file type can't be read. Use a voice note (opus, ogg, m4a, mp3, wav, webm) or a PNG, JPG or WebP screenshot.",
      });
      return null;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: 'bad_request', message: 'The file was empty.' });
      return null;
    }
    return { data: req.body, type: req.get('content-type')! };
  };
  const failed = (res: express.Response, error: unknown, what: string) => {
    const kind = error instanceof LlmError ? error.kind : 'unknown';
    // The kind and provider only: never anything the model heard or read.
    logger.warn(
      {
        requestId: res.locals.requestId,
        kind,
        provider: error instanceof LlmError ? error.provider : undefined,
      },
      `${what} failed`,
    );
    if (kind === 'unsupported') {
      res.status(503).json({
        error: 'media_unavailable',
        message:
          'Voice notes and screenshots are not set up on this server. Paste the text instead.',
      });
      return;
    }
    res.status(502).json({
      error: 'media_failed',
      message:
        kind === 'rate_limited'
          ? 'The reading service is busy right now. Try again in a minute, or paste the text.'
          : "Couldn't read that right now. Try again, or paste the text.",
    });
  };

  router.post(
    '/transcribe',
    limiter,
    callLimiter,
    express.raw({ type: [...AUDIO_TYPES], limit: MEDIA_LIMITS.audioBytes }),
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const file = fileOf(req, res, AUDIO_TYPES);
      if (!file) return;
      try {
        const transcript = await media.speech.transcribe({
          audio: file.data,
          mimeType: file.type,
          timeoutMs: TIMEOUT_MS.speech,
        });
        const body: TranscribeResponse = transcript;
        res.json(body);
      } catch (error) {
        failed(res, error, 'transcription');
      }
    },
  );

  router.post(
    '/read-screenshot',
    limiter,
    express.raw({ type: [...IMAGE_TYPES], limit: MEDIA_LIMITS.imageBytes }),
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const file = fileOf(req, res, IMAGE_TYPES);
      if (!file) return;
      try {
        const reading = await media.images.readImage({
          image: file.data,
          mimeType: file.type.split(';')[0]!.trim(),
          timeoutMs: TIMEOUT_MS.image,
        });
        const body: ReadScreenshotResponse = reading;
        res.json(body);
      } catch (error) {
        failed(res, error, 'screenshot reading');
      }
    },
  );

  return router;
}
