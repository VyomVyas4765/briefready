import { HealthResponseSchema, type HealthResponse } from '@briefready/shared';

const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

/** Builds an API URL. With no VITE_API_URL (development) requests stay same-origin via the Vite proxy. */
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

const HEALTH_TIMEOUT_MS = 8_000;

/** Calls GET /api/health and validates the response. Also wakes up a sleeping server. */
export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const timeout = AbortSignal.timeout(HEALTH_TIMEOUT_MS);
  const response = await fetch(apiUrl('/api/health'), {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Health check failed with status ${response.status}`);
  return HealthResponseSchema.parse(await response.json());
}
