/**
 * The public Trust report and "Not useful" feedback.
 *
 *   POST /api/trust/runs   an eval run, from CI only (Authorization: Bearer TRUST_TOKEN)
 *   GET  /api/trust        the latest runs (the newest with its per-case rows) and the feedback counts
 *   POST /api/feedback     "Not useful" on a flag: its type (and loaded word id), never any text
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  FeedbackRequestSchema,
  lexicon,
  TrustRunSchema,
  type TrustResponse,
} from '@briefready/shared';
import type { Env } from '../env';
import type { Logger } from '../logger';
import type { TrustStore } from '../trust/store';

/** Runs shown for the trend lines. */
const SHOWN_RUNS = 30;
const LOADED_WORDS = new Set(lexicon.loadedWords.map((word) => word.id));

const hash = (value: string) => createHash('sha256').update(value).digest();

export function trustRouter(env: Env, logger: Logger, store: TrustStore | null): Router {
  const router = Router();
  const limit = (perHour: number) =>
    rateLimit({
      windowMs: 60 * 60 * 1000,
      limit: perHour,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (_req, res) =>
        res.status(429).json({ error: 'rate_limited', message: 'Too many requests for now.' }),
    });
  const unavailable = (res: express.Response) =>
    res.status(503).json({
      error: 'trust_unavailable',
      message: "The Trust report isn't available right now.",
    });

  router.post('/trust/runs', limit(30), express.json({ limit: '256kb' }), async (req, res) => {
    const token = /^Bearer (.+)$/.exec(req.get('authorization') ?? '')?.[1] ?? '';
    if (!env.TRUST_TOKEN || !store) return void unavailable(res);
    // Compared as hashes, in constant time.
    if (!token || !timingSafeEqual(hash(token), hash(env.TRUST_TOKEN))) {
      res.status(401).json({ error: 'unauthorized', message: 'Not allowed.' });
      return;
    }
    const parsed = TrustRunSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'bad_request', message: "That run couldn't be read." });
      return;
    }
    try {
      await store.addRun(parsed.data);
      res.status(201).json({ ok: true });
    } catch (error) {
      logger.error({ err: error, requestId: res.locals.requestId }, 'trust run save failed');
      unavailable(res);
    }
  });

  router.get('/trust', limit(600), async (_req, res) => {
    if (!store) return void unavailable(res);
    try {
      const [runs, feedback] = await Promise.all([store.runs(SHOWN_RUNS), store.feedback()]);
      const body: TrustResponse = {
        // Only the newest run carries its per-case rows; the rest are for the trend lines.
        runs: runs.map((run, index) => {
          if (index === 0) return run;
          const { rows: _rows, ...summary } = run;
          return summary;
        }),
        feedback,
      };
      // Always the latest (a "Not useful" or a new run shows straight away); the read is cheap.
      res.set('Cache-Control', 'no-cache');
      res.json(body);
    } catch (error) {
      logger.error({ err: error, requestId: res.locals.requestId }, 'trust read failed');
      unavailable(res);
    }
  });

  router.post(
    '/feedback',
    limit(env.RATE_LIMIT_FEEDBACK_PER_HOUR),
    express.json({ limit: '1kb' }),
    async (req, res) => {
      const parsed = FeedbackRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'bad_request', message: "That feedback couldn't be read." });
        return;
      }
      if (!store) return void unavailable(res);
      // A loaded word is counted by its lexicon id only if the lexicon has it (no free text is ever kept).
      const { flagType, lexiconTermId } = parsed.data;
      const known = flagType === 'loaded_word' && lexiconTermId && LOADED_WORDS.has(lexiconTermId);
      try {
        await store.addFeedback({ flagType, ...(known ? { lexiconTermId } : {}) });
        res.status(204).end();
      } catch (error) {
        logger.error({ err: error, requestId: res.locals.requestId }, 'feedback save failed');
        unavailable(res);
      }
    },
  );

  return router;
}
