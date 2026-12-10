import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type ErrorRequestHandler, type Express, type RequestHandler } from 'express';
import helmet from 'helmet';
import type { ApiError } from '@briefready/shared';
import { isOriginAllowed, parseAllowedOrigins } from './cors';
import type { Env } from './env';
import type { Logger } from './logger';
import { createCaches, type Caches } from './cache';
import type { EngineTimeouts } from './engine/orchestrator';
import { createLlmFromEnv } from './llm';
import { createMediaFromEnv, type Media } from './media';
import type { LlmAdapter } from './llm/LlmAdapter';
import { analyzeRouter } from './routes/analyze';
import { healthRouter } from './routes/health';
import { mediaRouter } from './routes/media';
import { trustRouter } from './routes/trust';
import { memoryTrustStore, mongoTrustStore, type TrustStore } from './trust/store';
import { sharesRouter } from './routes/shares';
import { memoryShareStore, mongoShareStore, type ShareStore } from './shares/store';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

/** Gives every request an id (kept from X-Request-Id when it looks safe) and logs one line per response. */
function requestLogging(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const incoming = req.get('x-request-id');
    const requestId = incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
    res.locals.requestId = requestId;
    res.set('X-Request-Id', requestId);
    // Captured now: mounted routers rewrite req.path by the time the response finishes.
    const path = req.path;
    const startedAt = performance.now();
    res.on('finish', () => {
      // Method, path and timing only: request bodies (client text) are never logged.
      logger.info(
        {
          requestId,
          method: req.method,
          path,
          status: res.statusCode,
          ms: Math.round(performance.now() - startedAt),
        },
        'request',
      );
    });
    next();
  };
}

function sendError(res: express.Response, status: number, body: ApiError): void {
  res.status(status).json(body);
}

const notFound: RequestHandler = (_req, res) => {
  sendError(res, 404, { error: 'not_found', message: "This endpoint doesn't exist." });
};

function errorHandler(logger: Logger): ErrorRequestHandler {
  return (err: unknown, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const type = typeof err === 'object' && err !== null && 'type' in err ? err.type : undefined;
    if (type === 'entity.too.large') {
      sendError(res, 413, { error: 'payload_too_large', message: 'That request is too large.' });
      return;
    }
    if (type === 'entity.parse.failed') {
      sendError(res, 400, { error: 'bad_request', message: "The request body isn't valid JSON." });
      return;
    }
    logger.error({ requestId: res.locals.requestId, err }, 'unhandled error');
    sendError(res, 500, {
      error: 'internal',
      message: 'Something went wrong on our side. Please try again.',
    });
  };
}

export interface AppOptions {
  /** The AI connection (defaults to the one configured in the environment; null = quick mode only). */
  llm?: LlmAdapter | null;
  caches?: Caches;
  timeouts?: Partial<EngineTimeouts>;
  /** Where share links are stored (defaults to MongoDB from MONGODB_URI; null = sharing unavailable). */
  shares?: ShareStore | null;
  /** Speech and image reading (defaults to the providers configured in the environment). */
  media?: Media;
  /** The Trust report's runs and feedback (defaults like the share links; null = unavailable). */
  trust?: TrustStore | null;
}

export function createApp(env: Env, logger: Logger, options: AppOptions = {}): Express {
  const app = express();
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(requestLogging(logger));
  app.use(helmet());
  app.use(
    cors({
      // Requests without an Origin header (curl, server-to-server, same-origin) are allowed.
      origin: (origin, callback) => {
        callback(null, origin === undefined || isOriginAllowed(origin, allowedOrigins));
      },
      exposedHeaders: ['X-Request-Id', 'Retry-After'],
      maxAge: 600,
    }),
  );
  // Share links carry a whole brief (up to 200 KB), so they parse their own bodies, before the 64 KB default.
  const shares =
    options.shares !== undefined
      ? options.shares
      : env.SHARE_STORE === 'memory'
        ? memoryShareStore()
        : env.MONGODB_URI
          ? mongoShareStore(env.MONGODB_URI, logger)
          : null;
  app.use('/api', sharesRouter(env, logger, shares));
  // Voice notes (15 MB) and screenshots (6 MB) are files with their own limits, also before the default.
  app.use('/api', mediaRouter(env, logger, options.media ?? createMediaFromEnv(env)));
  const trust =
    options.trust !== undefined
      ? options.trust
      : env.SHARE_STORE === 'memory'
        ? memoryTrustStore()
        : env.MONGODB_URI
          ? mongoTrustStore(env.MONGODB_URI, logger)
          : null;
  // Eval runs (up to 256 KB) and feedback parse their own bodies too.
  app.use('/api', trustRouter(env, logger, trust));
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', healthRouter(env));
  app.use(
    '/api',
    analyzeRouter(env, logger, {
      llm: options.llm === undefined ? createLlmFromEnv(env, logger) : options.llm,
      logger,
      ...(options.caches ?? createCaches()),
      ...(options.timeouts ? { timeouts: options.timeouts } : {}),
    }),
  );
  app.use('/api', notFound);
  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}
