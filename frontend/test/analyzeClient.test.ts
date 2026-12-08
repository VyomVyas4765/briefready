import type { Analysis, AnalyzeEvent } from '@briefready/shared';
import { prepareTextInput, rulesPipeline } from '@briefready/shared';
import { describe, expect, it } from 'vitest';
import type { FallbackReason } from '../src/engine/analyzeClient';
import { analyzeStream, buildRequest } from '../src/engine/analyzeClient';

const REQUEST =
  'Hi, we run a small yoga studio in Pune. Need a simple website with class timings and online booking. ' +
  'Budget around 20k, live before Diwali. Call me on 98765 43210.';
const input = prepareTextInput(REQUEST);
const analysis: Analysis = rulesPipeline(input, { id: 'a-test', mode: 'freelancer' });

/** A fetch whose NDJSON body the test writes line by line. */
function fakeFetch(status = 200) {
  const queue: (string | null)[] = [];
  let wake: (() => void) | null = null;
  const encoder = new TextEncoder();
  const body = {
    getReader: () => ({
      read: async (): Promise<{ done: boolean; value?: Uint8Array }> => {
        while (!queue.length) await new Promise<void>((resolve) => (wake = resolve));
        const next = queue.shift()!;
        return next === null ? { done: true } : { done: false, value: encoder.encode(next) };
      },
    }),
  };
  let request: { body: string } | undefined;
  const fetchImpl = (async (_url: string, init: { body: string }) => {
    request = init;
    return { ok: status >= 200 && status < 300, status, body } as unknown as Response;
  }) as unknown as typeof fetch;
  const push = (line: string | null) => {
    queue.push(line);
    wake?.();
    wake = null;
  };
  return {
    fetchImpl,
    send: (event: AnalyzeEvent | string) =>
      push(typeof event === 'string' ? event : `${JSON.stringify(event)}\n`),
    end: () => push(null),
    sentBody: () => (request ? JSON.parse(request.body) : undefined),
  };
}

/** Runs a stream and records what the handlers saw. */
function run(
  fetchImpl: typeof fetch,
  timing: { fallbackAfterMs?: number; maxWaitMs?: number } = {},
) {
  const seen = {
    events: [] as string[],
    fallbacks: [] as FallbackReason[],
    done: [] as Analysis[],
    settled: false,
  };
  let resolveSettled!: () => void;
  const settledPromise = new Promise<void>((resolve) => (resolveSettled = resolve));
  const handle = analyzeStream(
    input,
    { mode: 'freelancer', fetchImpl, fallbackAfterMs: 1000, maxWaitMs: 2000, ...timing },
    {
      onEvent: (e) => seen.events.push(e.type),
      onFallback: (reason) => seen.fallbacks.push(reason),
      onDone: (a) => seen.done.push(a),
      onSettled: () => {
        seen.settled = true;
        resolveSettled();
      },
    },
  );
  return { seen, settled: settledPromise, handle };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('buildRequest', () => {
  it('sends only the masked text, never the contact details', () => {
    const request = buildRequest(input, { mode: 'freelancer', typeHint: 'website' });
    expect(request.text).not.toContain('98765');
    expect(request.text).toBe(input.masked);
    expect(request).toMatchObject({ kind: 'text', mode: 'freelancer', typeHint: 'website' });
    expect(JSON.stringify(request)).not.toContain('maskMap');
  });
});

describe('analyzeStream', () => {
  it('streams events in order and hands over the full analysis', async () => {
    const api = fakeFetch();
    const { seen, settled } = run(api.fetchImpl);
    api.send({
      type: 'accepted',
      analysisId: 'a-test',
      engineVersion: analysis.engineVersion,
      cached: false,
    });
    api.send({ type: 'patch', data: { points: analysis.points } });
    // Two events in one chunk, and one split across chunks.
    const done = JSON.stringify({ type: 'done', analysis });
    api.send(
      `${JSON.stringify({ type: 'stage', stage: 'extract', status: 'done' })}\n${done.slice(0, 40)}`,
    );
    api.send(`${done.slice(40)}\n`);
    api.end();
    await settled;
    expect(seen.events).toEqual(['accepted', 'patch', 'stage', 'done']);
    expect(seen.fallbacks).toEqual([]);
    expect(seen.done[0]?.id).toBe('a-test');
    expect(api.sentBody()).toMatchObject({ kind: 'text', mode: 'freelancer' });
  });

  it('falls back to quick mode when the API is busy (429)', async () => {
    const { seen, settled } = run(fakeFetch(429).fetchImpl);
    await settled;
    expect(seen.fallbacks).toEqual(['busy']);
    expect(seen.done).toEqual([]);
  });

  it('falls back when the API cannot be reached', async () => {
    const failing = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const { seen, settled } = run(failing);
    await settled;
    expect(seen.fallbacks).toEqual(['unreachable']);
  });

  it('stops trusting a stream that sends a malformed event', async () => {
    const api = fakeFetch();
    const { seen, settled } = run(api.fetchImpl);
    api.send({
      type: 'accepted',
      analysisId: 'a-test',
      engineVersion: analysis.engineVersion,
      cached: false,
    });
    api.send('{"type":"patch","data":{"points":"not a list"}}\n');
    api.send({ type: 'done', analysis });
    await settled;
    expect(seen.fallbacks).toEqual(['error']);
    expect(seen.done).toEqual([]);
    expect(seen.events).toEqual(['accepted']);
  });

  it('treats an error event as a fallback, and rate limits as busy', async () => {
    const api = fakeFetch();
    const { seen, settled } = run(api.fetchImpl);
    api.send({
      type: 'error',
      code: 'rate_limited',
      message: 'Too many requests',
      fallback: 'rules',
    } as AnalyzeEvent);
    api.end();
    await settled;
    expect(seen.fallbacks).toEqual(['busy']);
  });

  it('falls back when the stream ends without a result', async () => {
    const api = fakeFetch();
    const { seen, settled } = run(api.fetchImpl);
    api.send({
      type: 'accepted',
      analysisId: 'a-test',
      engineVersion: analysis.engineVersion,
      cached: false,
    });
    api.end();
    await settled;
    expect(seen.fallbacks).toEqual(['error']);
  });

  it('starts quick mode when no points arrive in time, then upgrades when the result comes', async () => {
    const api = fakeFetch();
    const { seen, settled } = run(api.fetchImpl, { fallbackAfterMs: 20, maxWaitMs: 2000 });
    api.send({
      type: 'accepted',
      analysisId: 'a-test',
      engineVersion: analysis.engineVersion,
      cached: false,
    });
    await wait(60);
    expect(seen.fallbacks).toEqual(['slow']);
    expect(seen.settled).toBe(false);
    api.send({ type: 'done', analysis });
    api.end();
    await settled;
    expect(seen.done).toHaveLength(1);
    expect(seen.fallbacks).toEqual(['slow']);
  });

  it('does not fall back once points are streaming, however slow the rest is', async () => {
    const api = fakeFetch();
    const { seen, settled } = run(api.fetchImpl, { fallbackAfterMs: 20, maxWaitMs: 2000 });
    api.send({ type: 'patch', data: { points: analysis.points } });
    await wait(60);
    api.send({ type: 'done', analysis });
    api.end();
    await settled;
    expect(seen.fallbacks).toEqual([]);
    expect(seen.done).toHaveLength(1);
  });

  it('gives up after the maximum wait', async () => {
    const api = fakeFetch();
    const { seen, settled } = run(api.fetchImpl, { fallbackAfterMs: 1000, maxWaitMs: 40 });
    await settled;
    expect(seen.fallbacks).toEqual(['slow']);
    expect(seen.done).toEqual([]);
  });

  it('reports nothing after cancel', async () => {
    const api = fakeFetch();
    const { seen, handle } = run(api.fetchImpl, { fallbackAfterMs: 20 });
    handle.cancel();
    api.send({ type: 'done', analysis });
    api.end();
    await wait(60);
    expect(seen.fallbacks).toEqual([]);
    expect(seen.done).toEqual([]);
  });
});
