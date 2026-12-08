import { apiUrl } from './api-url';

/**
 * Wakes up a sleeping API in the background (the landing page calls it on load). No parsing and no schema
 * library, so it costs the landing page almost nothing; failures are ignored.
 */
export function pingApi(signal?: AbortSignal): void {
  fetch(apiUrl('/api/health'), { signal, headers: { Accept: 'application/json' } }).catch(
    () => undefined,
  );
}
