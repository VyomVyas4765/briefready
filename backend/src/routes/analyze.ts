/**
 * POST /api/analyze: streams the analysis as NDJSON (one JSON event per line), stage by stage. Bad bodies get
 * a 400 before the stream starts; once it has started, a crash becomes an `error` event, never a broken stream.
 */
import { AnalyzeEventSchema, AnalyzeRequestSchema, type AnalyzeEvent } from '@briefready/shared';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Env } from '../env';
import type { Logger } from '../logger';
import { runAnalysis, type EngineDeps } from '../engine/orchestrator';

export function analyzeRouter(env: Env, logger: Logger, deps: EngineDeps): Router {
  const router = Router();

  const limiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: env.RATE_LIMIT_ANALYZE_PER_10MIN,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res, _next, options) => {
      res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
      res.status(429).json({
        error: 'rate_limited',
        message: 'Lots of requests right now. Quick mode still works.',
      });
    },
  });

  router.post('/analyze', limiter, async (req, res) => {
    const parsed = AnalyzeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'bad_request', message: "That request couldn't be read." });
      return;
    }

    res.status(200);
    res.set({
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    const requestId = res.locals.requestId as string | undefined;
    const emit = (event: AnalyzeEvent) => {
      if (res.writableEnded || controller.signal.aborted) return;
      const checked = AnalyzeEventSchema.safeParse(event);
      if (!checked.success) {
        // A bug on our side: log it and tell the client to fall back, rather than send something invalid.
        logger.error(
          { requestId, type: event.type, issues: checked.error.issues.slice(0, 3) },
          'invalid stream event',
        );
        res.write(
          `${JSON.stringify({ type: 'error', code: 'internal', message: 'Something went wrong on our side.', fallback: 'rules' })}\n`,
        );
        return;
      }
      res.write(`${JSON.stringify(event)}\n`);
    };

    try {
      await runAnalysis(
        parsed.data,
        { ...deps, logger: logger.child({ requestId }) },
        emit,
        controller.signal,
      );
    } catch (error) {
      logger.error({ requestId, err: error }, 'analysis crashed');
      emit({
        type: 'error',
        code: 'internal',
        message: 'Something went wrong on our side. Your text is safe — try again.',
        fallback: 'rules',
      });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  return router;
}
