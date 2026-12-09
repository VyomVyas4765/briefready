import type { HealthResponse } from '@briefready/shared';

import { apiUrl } from './api-url';

export { apiUrl };

const HEALTH_TIMEOUT_MS = 8_000;

/** Calls GET /api/health and validates the response. Also wakes up a sleeping server. */
export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const timeout = AbortSignal.timeout(HEALTH_TIMEOUT_MS);
  const response = await fetch(apiUrl('/api/health'), {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Health check failed with status ${response.status}`);
  const { HealthResponseSchema } = await import('@briefready/shared/schemas');
  return HealthResponseSchema.parse(await response.json());
}
