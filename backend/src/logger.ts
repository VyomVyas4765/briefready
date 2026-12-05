import { pino, type Logger } from 'pino';
import type { Env } from './env';

/**
 * Structured JSON logs. Client text is never logged in production (not even masked); only request ids,
 * timings and outcomes.
 */
export function createLogger(env: Pick<Env, 'LOG_LEVEL' | 'NODE_ENV'>): Logger {
  return pino({
    level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
    base: { service: 'briefready-api' },
    redact: ['req.headers.authorization', 'req.headers.cookie', 'req.headers["x-delete-token"]'],
  });
}

export type { Logger };
