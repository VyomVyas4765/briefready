import { Router } from 'express';
import { ENGINE_VERSION, HealthResponseSchema, type HealthResponse } from '@briefready/shared';
import { isLlmConfigured, type Env } from '../env';

/** Cheap liveness check. The landing page and Home call it to wake the server up. */
export function healthRouter(env: Env): Router {
  const router = Router();
  router.get('/health', (_req, res) => {
    const body: HealthResponse = HealthResponseSchema.parse({
      ok: true,
      engineVersion: ENGINE_VERSION,
      llm: isLlmConfigured(env) ? 'configured' : 'missing',
      time: new Date().toISOString(),
    });
    res.set('Cache-Control', 'no-store').json(body);
  });
  return router;
}
