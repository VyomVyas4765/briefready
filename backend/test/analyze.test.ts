import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  AnalysisSchema,
  AnalyzeEventSchema,
  parseWhatsApp,
  prepareChatInput,
  type Analysis,
  type AnalyzeEvent,
} from '@briefready/shared';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createApp, type AppOptions } from '../src/app';
import { createCaches } from '../src/cache';
import { parseEnv } from '../src/env';
import { MockAdapter, type MockFailure } from '../src/llm/mock';
import { ResilientLlm } from '../src/llm/resilient';
import { createLogger } from '../src/logger';

function makeApp(
  options: { failures?: MockFailure[]; env?: NodeJS.ProcessEnv; app?: AppOptions } = {},
) {
  const env = parseEnv({ NODE_ENV: 'test', ...options.env });
  const llm = new ResilientLlm({
    primary: new MockAdapter({ failures: options.failures ?? [], slowMs: 5_000 }),
    maxConcurrency: 8,
    retryDelayMs: { min: 0, max: 0 },
  });
  return createApp(env, createLogger(env), { llm, caches: createCaches(), ...options.app });
}

/** Posts to /api/analyze and returns the parsed NDJSON events. */
async function analyze(
  app: ReturnType<typeof makeApp>,
  body: object,
): Promise<{ status: number; events: AnalyzeEvent[]; raw: string }> {
  const res = await request(app)
    .post('/api/analyze')
    .send(body)
    .buffer(true)
    .parse((response, callback) => {
      let data = '';
      response.setEncoding('utf8');
      response.on('data', (chunk: string) => (data += chunk));
      response.on('end', () => callback(null, data));
    });
  const raw = res.body as string;
  const events =
    res.status === 200
      ? raw
          .trim()
          .split('\n')
          .map((line) => AnalyzeEventSchema.parse(JSON.parse(line)))
      : [];
  return { status: res.status, events, raw };
}

const doneOf = (events: AnalyzeEvent[]): Analysis => {
  const done = events.at(-1);
  if (done?.type !== 'done') throw new Error(`last event was ${done?.type}`);
  return done.analysis;
};

const textRequest = (text: string) => ({ kind: 'text', text, mode: 'freelancer' });

describe('POST /api/analyze: streaming', () => {
  it('streams accepted → stages → done as valid NDJSON, with a valid full analysis', async () => {
    const { status, events } = await analyze(
      makeApp(),
      textRequest('Build a modern website quickly'),
    );
    expect(status).toBe(200);
    expect(events[0]).toMatchObject({ type: 'accepted', cached: false });
    const stages = events
      .filter((e) => e.type === 'stage')
      .map((e) => (e.type === 'stage' ? `${e.stage}:${e.status}` : ''));
    expect(stages).toEqual([
      'extract:started',
      'extract:done',
      'verify:started',
      'verify:done',
      'readers:started',
      'readers:done',
      'cluster:started',
      'cluster:done',
      'derive:started',
      'derive:done',
    ]);
    const analysis = AnalysisSchema.parse(doneOf(events));
    expect(analysis.engineMode).toBe('full');
    expect(analysis.input.raw).toBeUndefined();
    expect(analysis.input.maskMap).toBeUndefined();
    const confirmed = analysis.points
      .filter((p) => p.status === 'confirmed')
      .map((p) => p.statement);
    const unclear = analysis.points
      .filter((p) => p.status === 'unclear')
      .map((p) => p.quotes[0]?.text);
    expect(confirmed).toEqual(['A website']);
    expect(unclear).toEqual(expect.arrayContaining(['modern', 'quickly']));
    expect(analysis.questions.filter((q) => q.visible).length).toBeLessThanOrEqual(7);
  });

  it('sends no-store and no-buffering headers', async () => {
    const res = await request(makeApp()).post('/api/analyze').send(textRequest('Need a logo'));
    expect(res.headers['content-type']).toMatch(/application\/x-ndjson/);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-accel-buffering']).toBe('no');
  });

  it('replays a cached analysis instantly for the same text', async () => {
    const app = makeApp();
    const first = await analyze(app, textRequest('Need a logo for my bakery, minimal'));
    const second = await analyze(app, textRequest('Need a logo for my bakery, minimal'));
    expect(second.events.map((e) => e.type)).toEqual(['accepted', 'done']);
    expect(second.events[0]).toMatchObject({ cached: true });
    expect(doneOf(second.events).id).toBe(doneOf(first.events).id);
  });

  it('keeps quotes inside the client’s chat messages', async () => {
    const chat = parseWhatsApp(
      readFileSync(
        join(import.meta.dirname, '..', '..', 'data', 'chat-android-sample.txt'),
        'utf8',
      ),
    );
    const { input } = prepareChatInput(chat, 'Kapoor Sweets');
    const { events } = await analyze(makeApp(), {
      kind: 'chat',
      text: input.masked,
      messages: input.messages!.map((m) => ({ id: m.id, role: m.role, text: m.text })),
      mode: 'freelancer',
    });
    const analysis = doneOf(events);
    const clientSpans = analysis.input
      .messages!.filter((m) => m.role === 'client')
      .map((m) => m.span!);
    for (const point of analysis.points) {
      for (const quote of point.quotes) {
        expect(
          clientSpans.some((s) => s.start <= quote.span.start && quote.span.end <= s.end),
        ).toBe(true);
      }
    }
    expect(analysis.aids.contradictions.map((c) => c.slotId).sort()).toEqual(['budget', 'pages']);
  });
});

describe('POST /api/analyze: failures still produce a brief', () => {
  it('falls back to rules when extraction fails', async () => {
    const { events } = await analyze(
      makeApp({ failures: ['fail-extract'] }),
      textRequest('Build a modern website quickly'),
    );
    expect(
      events.some((e) => e.type === 'stage' && e.stage === 'extract' && e.status === 'failed'),
    ).toBe(true);
    expect(events.some((e) => e.type === 'notice' && e.notice.kind === 'rules_mode')).toBe(true);
    const analysis = doneOf(events);
    expect(analysis.engineMode).toBe('rules');
    expect(analysis.notices[0]?.kind).toBe('rules_mode');
    expect(analysis.points.length).toBeGreaterThan(0);
  });

  it('repairs invalid AI output once and continues', async () => {
    const { events } = await analyze(
      makeApp({ failures: ['invalid-json'] }),
      textRequest('Build a modern website quickly'),
    );
    expect(doneOf(events).engineMode).toBe('full');
  });

  it('carries on with 2 of 4 readers, and says so', async () => {
    const { events } = await analyze(
      makeApp({ failures: ['two-readers'] }),
      textRequest('Build a modern website quickly'),
    );
    const analysis = doneOf(events);
    expect(analysis.notices.map((n) => n.kind)).toContain('partial_readers');
    expect(analysis.timings?.readersAnswered).toBe(2);
  });

  it('groups readings by shared words when embeddings fail', async () => {
    const { events } = await analyze(
      makeApp({ failures: ['embed-fail'] }),
      textRequest('Build a modern website quickly'),
    );
    const methods = doneOf(events)
      .points.map((p) => p.ambiguity?.method)
      .filter(Boolean);
    expect(methods.length).toBeGreaterThan(0);
    expect(methods.every((m) => m === 'lexical')).toBe(true);
  });

  it('finishes with the rules result when the AI is too slow', async () => {
    const app = makeApp({
      failures: ['slow'],
      app: { timeouts: { extract: 200, reader: 200, embed: 200, total: 1_000 } },
    });
    const started = Date.now();
    const { events } = await analyze(app, textRequest('Build a modern website quickly'));
    expect(Date.now() - started).toBeLessThan(3_000);
    expect(doneOf(events).engineMode).toBe('rules');
  });

  it('works without any AI configured (quick mode only)', async () => {
    const { events } = await analyze(
      makeApp({ app: { llm: null } }),
      textRequest('Build a modern website quickly'),
    );
    expect(events.map((e) => e.type)).toEqual(['accepted', 'patch', 'notice', 'done']);
    expect(doneOf(events).engineMode).toBe('rules');
  });

  it('handles a non-request without piles', async () => {
    const { events } = await analyze(makeApp(), textRequest('asdf qwerty zxcv lorem ipsum'));
    const analysis = doneOf(events);
    expect(analysis.isProjectRequest).toBe(false);
    expect(analysis.points).toEqual([]);
    expect(analysis.readiness.band).toBe('not_applicable');
  });

  it('runs "Analyse anyway" when asked to', async () => {
    const { events } = await analyze(makeApp(), {
      ...textRequest('hi, how are you?'),
      forceRequest: true,
    });
    expect(doneOf(events).isProjectRequest).toBe(true);
  });
});

describe('POST /api/analyze: limits', () => {
  it('rejects a bad body with 400 before streaming', async () => {
    const res = await request(makeApp())
      .post('/api/analyze')
      .send({ kind: 'text', text: '   ', mode: 'freelancer' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('bad_request');
  });

  it('rejects a body over 64 KB with 413', async () => {
    const res = await request(makeApp())
      .post('/api/analyze')
      .send(textRequest('a'.repeat(70_000)));
    expect(res.status).toBe(413);
  });

  it('truncates text over 12,000 characters and says so', async () => {
    const { events } = await analyze(
      makeApp(),
      textRequest('Need a website with booking. '.repeat(500)),
    );
    const analysis = doneOf(events);
    expect(analysis.input.masked.length).toBe(12_000);
    expect(analysis.notices.map((n) => n.kind)).toContain('truncated');
  });

  it('rate-limits with 429 and Retry-After', async () => {
    const app = makeApp({ env: { RATE_LIMIT_ANALYZE_PER_10MIN: '2' } });
    await request(app).post('/api/analyze').send(textRequest('Need a logo'));
    await request(app).post('/api/analyze').send(textRequest('Need a logo too'));
    const res = await request(app).post('/api/analyze').send(textRequest('Need a third logo'));
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('rate_limited');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });
});
