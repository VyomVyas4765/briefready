import { useSyncExternalStore } from 'react';
import { apiUrl } from './api-url';

/**
 * Is the AI server awake? The free API host sleeps after 15 minutes without traffic and takes about a
 * minute to wake. Every page starts waking it on load, so the minute passes while people read and paste;
 * Home shows the state, and an analysis started meanwhile shows quick results at once and upgrades later.
 *
 * - `unknown`: not checked yet, or the last answer is too old to trust
 * - `waking`: asked, and no answer within a moment (a cold start)
 * - `ready`: answered recently
 * - `unavailable`: no answer after a long wait (down, or offline)
 */
export type ApiState = 'unknown' | 'waking' | 'ready' | 'unavailable';

/** A health check slower than this means the server is starting up. */
const SLOW_MS = 1_500;
/** Long enough for a cold start (Render: about 50–60 s), with room to spare. */
const GIVE_UP_MS = 100_000;
const RETRY_MS = 3_000;
/** The host sleeps after 15 idle minutes; an answer older than this no longer proves it's awake. */
const FRESH_MS = 10 * 60_000;

let state: ApiState = 'unknown';
let lastOk = 0;
let sawWaking = false;
let running: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

function setState(next: ApiState) {
  if (next === 'waking') sawWaking = true;
  if (next === state) return;
  state = next;
  listeners.forEach((listener) => listener());
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** True when the server answered recently, so an analysis can start straight away. */
export function apiIsAwake(): boolean {
  return state === 'ready' && Date.now() - lastOk < FRESH_MS;
}

/** Any successful API answer (e.g. a finished analysis) proves the server is awake. */
export function markApiAwake(): void {
  lastOk = Date.now();
  setState('ready');
}

/**
 * Wakes the server if needed and resolves true once it answers (false after a long wait or when offline).
 * Safe to call often: it returns at once when the server answered recently, and shares one check in flight.
 */
export function wakeApi(): Promise<boolean> {
  if (apiIsAwake()) return Promise.resolve(true);
  if (running) return running;
  running = (async () => {
    const started = Date.now();
    const slow = setTimeout(() => setState('waking'), SLOW_MS);
    try {
      while (Date.now() - started < GIVE_UP_MS) {
        try {
          const response = await fetch(apiUrl('/api/health'), {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
            signal: AbortSignal.timeout(Math.max(1_000, GIVE_UP_MS - (Date.now() - started))),
          });
          if (response.ok) {
            markApiAwake();
            return true;
          }
        } catch {
          // Not up yet (or a network blip): try again shortly.
        }
        if (!navigator.onLine) break;
        await wait(RETRY_MS);
      }
      setState('unavailable');
      return false;
    } finally {
      clearTimeout(slow);
      running = null;
    }
  })();
  return running;
}

/** Starts waking the server now, and again whenever the tab comes back after the server may have slept. */
export function keepApiWarm(): void {
  void wakeApi();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void wakeApi();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The server's state, plus whether it was asleep earlier in this visit (so "AI ready" is worth saying). */
export function useApiState(): { state: ApiState; wasAsleep: boolean } {
  const current = useSyncExternalStore(subscribe, () => state);
  return { state: current, wasAsleep: sawWaking };
}
