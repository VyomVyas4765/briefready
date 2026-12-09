import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  CreateShareResponseSchema,
  GetShareResponseSchema,
  type SharedBrief,
} from '@briefready/shared';
import { createApp } from '../src/app';
import { parseEnv } from '../src/env';
import { createLogger } from '../src/logger';
import { memoryShareStore, type ShareStore } from '../src/shares/store';

function makeApp(
  shares: ShareStore | null = memoryShareStore(),
  overrides: NodeJS.ProcessEnv = {},
) {
  const env = parseEnv({ NODE_ENV: 'test', PUBLIC_APP_URL: 'https://brief.example', ...overrides });
  return createApp(env, createLogger(env), { llm: null, shares });
}

const snapshot: SharedBrief = {
  title: 'Website brief',
  statusLine: 'Not ready to quote · 1 confirmed · 2 unclear · 3 missing',
  date: '9 Dec 2026',
  sections: [{ id: 'summary', heading: 'Summary', text: 'The client wants a website.' }],
  createdAt: '2026-12-09T10:00:00.000Z',
  engineVersion: '0.2.0',
};

describe('share links', () => {
  it('creates a link, opens it, and revokes it with the delete token', async () => {
    const app = makeApp();
    const created = await request(app).post('/api/shares').send({ snapshot });
    expect(created.status).toBe(201);
    const body = CreateShareResponseSchema.parse(created.body);
    expect(body.url).toBe(`https://brief.example/s/${body.id}`);
    expect(new Date(body.expiresAt).getTime() - Date.now()).toBeGreaterThan(6.9 * 24 * 3600 * 1000);

    const opened = await request(app).get(`/api/shares/${body.id}`);
    expect(opened.status).toBe(200);
    expect(opened.headers['x-robots-tag']).toBe('noindex');
    expect(GetShareResponseSchema.parse(opened.body).snapshot.title).toBe('Website brief');

    const wrong = await request(app)
      .delete(`/api/shares/${body.id}`)
      .set('X-Delete-Token', 'x'.repeat(24));
    expect(wrong.status).toBe(403);
    const revoked = await request(app)
      .delete(`/api/shares/${body.id}`)
      .set('X-Delete-Token', body.deleteToken);
    expect(revoked.status).toBe(204);
    expect((await request(app).get(`/api/shares/${body.id}`)).status).toBe(410);
  });

  it('stores only a hash of the delete token, and nothing but the snapshot', async () => {
    const store = memoryShareStore();
    const app = makeApp(store);
    const { body } = await request(app).post('/api/shares').send({ snapshot });
    const record = await store.get(body.id);
    expect(record?.deleteTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(record)).not.toContain(body.deleteToken);
  });

  it('answers 404 for unknown or malformed ids, 410 once expired', async () => {
    const store = memoryShareStore();
    const app = makeApp(store);
    expect((await request(app).get('/api/shares/abcdefghijkl')).status).toBe(404);
    expect((await request(app).get('/api/shares/bad')).status).toBe(404);
    await store.create({
      _id: 'expiredLink1',
      snapshot,
      deleteTokenHash: '0'.repeat(64),
      createdAt: new Date(Date.now() - 8 * 86_400_000),
      expiresAt: new Date(Date.now() - 86_400_000),
    });
    expect((await request(app).get('/api/shares/expiredLink1')).status).toBe(410);
  });

  it('rejects an invalid snapshot and accepts one larger than 64 KB', async () => {
    const app = makeApp();
    expect(
      (
        await request(app)
          .post('/api/shares')
          .send({ snapshot: { title: 1 } })
      ).status,
    ).toBe(400);
    const big = {
      ...snapshot,
      sections: [{ id: 'notes', heading: 'Notes', text: 'x'.repeat(100_000) }],
    };
    expect((await request(app).post('/api/shares').send({ snapshot: big })).status).toBe(201);
  });

  it('says sharing is unavailable when no database is configured', async () => {
    const res = await request(makeApp(null)).post('/api/shares').send({ snapshot });
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('shares_unavailable');
  });
});
