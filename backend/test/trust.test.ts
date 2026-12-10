import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TrustResponseSchema, type TrustRun } from '@briefready/shared';
import { createApp } from '../src/app';
import { parseEnv } from '../src/env';
import { createLogger } from '../src/logger';
import { KEEP_RUNS, memoryTrustStore, type TrustStore } from '../src/trust/store';

const TOKEN = 'a-long-test-token-for-the-trust-report';

function makeApp(trust: TrustStore | null = memoryTrustStore(), overrides: NodeJS.ProcessEnv = {}) {
  const env = parseEnv({
    NODE_ENV: 'test',
    SHARE_STORE: 'memory',
    TRUST_TOKEN: TOKEN,
    ...overrides,
  });
  return createApp(env, createLogger(env), { llm: null, trust });
}

const run = (at: string, unclear = 88.6): TrustRun => ({
  at,
  commit: 'f98c2db',
  engineVersion: '0.2.0',
  ai: 'gemini',
  cases: 60,
  metrics: [
    {
      key: 'quotes_verified',
      label: 'Quotes verified',
      value: 100,
      unit: 'percent',
      hit: 214,
      total: 214,
      target: '100%',
      pass: true,
    },
    {
      key: 'unclear_recall',
      label: 'Unclear found',
      value: unclear,
      unit: 'percent',
      hit: 39,
      total: 44,
      target: '≥ 80%',
      pass: unclear >= 80,
    },
  ],
  rows: [
    {
      id: 'modern-website',
      group: 'sample',
      engineMode: 'full',
      ms: 2600,
      passed: true,
      failures: [],
    },
  ],
});

describe('Trust report', () => {
  it('takes runs only from CI (with the token), and shows them newest first', async () => {
    const app = makeApp();
    const post = (body: object, token?: string) => {
      const req = request(app).post('/api/trust/runs').send(body);
      return token ? req.set('Authorization', `Bearer ${token}`) : req;
    };
    expect((await post(run('2026-12-10T10:00:00.000Z'))).status).toBe(401);
    expect((await post(run('2026-12-10T10:00:00.000Z'), 'wrong')).status).toBe(401);
    expect((await post({ at: 'yesterday' }, TOKEN)).status).toBe(400);
    expect((await post(run('2026-12-10T10:00:00.000Z', 70), TOKEN)).status).toBe(201);
    expect((await post(run('2026-12-11T10:00:00.000Z'), TOKEN)).status).toBe(201);

    const res = await request(app).get('/api/trust');
    expect(res.status).toBe(200);
    const body = TrustResponseSchema.parse(res.body);
    expect(body.runs.map((r) => r.at)).toEqual([
      '2026-12-11T10:00:00.000Z',
      '2026-12-10T10:00:00.000Z',
    ]);
    // Only the newest carries its per-case rows.
    expect(body.runs[0]!.rows).toHaveLength(1);
    expect(body.runs[1]!.rows).toBeUndefined();
  });

  it('keeps the newest 100 runs', async () => {
    const store = memoryTrustStore();
    for (let i = 0; i < KEEP_RUNS + 5; i++) {
      await store.addRun(run(new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString()));
    }
    const runs = await store.runs(1000);
    expect(runs).toHaveLength(KEEP_RUNS);
    expect(runs.at(-1)!.at).toBe(new Date(Date.UTC(2026, 11, 1, 0, 5)).toISOString());
  });

  it('turns posting off without a token, and says so plainly without a database', async () => {
    const noToken = makeApp(memoryTrustStore(), { TRUST_TOKEN: '' });
    expect(
      (
        await request(noToken)
          .post('/api/trust/runs')
          .set('Authorization', 'Bearer x')
          .send(run('2026-12-10T10:00:00.000Z'))
      ).status,
    ).toBe(503);
    expect((await request(makeApp(null)).get('/api/trust')).status).toBe(503);
  });
});

describe('"Not useful" feedback', () => {
  it('counts the flag type (and a known loaded word), never any text', async () => {
    const store = memoryTrustStore();
    const app = makeApp(store);
    const send = (body: object) => request(app).post('/api/feedback').send(body);
    expect((await send({ flagType: 'loaded_word', lexiconTermId: 'modern' })).status).toBe(204);
    expect((await send({ flagType: 'loaded_word', lexiconTermId: 'modern' })).status).toBe(204);
    expect((await send({ flagType: 'clone' })).status).toBe(204);
    // An unknown term is counted under its flag type only.
    expect((await send({ flagType: 'loaded_word', lexiconTermId: 'not-a-term' })).status).toBe(204);
    expect((await send({ flagType: 'made_up' })).status).toBe(400);
    expect((await send({ flagType: 'clone', note: 'the client said…' })).status).toBe(204);
    expect((await send({ flagType: 'loaded_word', lexiconTermId: 'Has Spaces!' })).status).toBe(
      400,
    );

    const body = TrustResponseSchema.parse((await request(app).get('/api/trust')).body);
    expect(body.feedback).toEqual([
      { flagType: 'loaded_word', lexiconTermId: 'modern', count: 2 },
      { flagType: 'clone', count: 2 },
      { flagType: 'loaded_word', count: 1 },
    ]);
    expect(JSON.stringify(await store.feedback())).not.toContain('client said');
  });

  it('limits how often one address can send it', async () => {
    const app = makeApp(memoryTrustStore(), { RATE_LIMIT_FEEDBACK_PER_HOUR: '2' });
    const send = () => request(app).post('/api/feedback').send({ flagType: 'clone' });
    expect((await send()).status).toBe(204);
    expect((await send()).status).toBe(204);
    expect((await send()).status).toBe(429);
  });
});
