import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  AnswersResponseSchema,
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

describe('client answers through a link', () => {
  const asking: SharedBrief = {
    ...snapshot,
    sections: [
      {
        id: 'open',
        heading: 'Before I can quote',
        items: [
          {
            id: 'q-missing-budget',
            text: 'Budget',
            question: 'What budget range do you have in mind?',
            options: ['Under ₹10,000', '₹10,000–25,000'],
            allowOther: true,
          },
          { id: 'q-unclear-deadline', text: 'Deadline', question: 'By when do you need it?' },
          { id: 'open-also', text: 'Also to agree', detail: 'Hosting' },
        ],
      },
    ],
  };
  const share = async (app: ReturnType<typeof makeApp>) =>
    CreateShareResponseSchema.parse(
      (await request(app).post('/api/shares').send({ snapshot: asking })).body,
    );

  it('stores the answers, shows them on the page, and only the owner reads them back', async () => {
    const app = makeApp();
    const link = await share(app);
    const sent = await request(app)
      .post(`/api/shares/${link.id}/replies`)
      .send({ answers: [{ questionId: 'q-missing-budget', text: '₹10,000–25,000', choice: 1 }] });
    expect(sent.status).toBe(200);
    expect(sent.headers['cache-control']).toBe('no-store');
    const body = AnswersResponseSchema.parse(sent.body);
    expect(body.questions).toBe(2);
    expect(body.answers).toEqual([
      {
        questionId: 'q-missing-budget',
        question: 'What budget range do you have in mind?',
        text: '₹10,000–25,000',
        choice: 1,
        at: expect.any(String),
      },
    ]);

    const page = GetShareResponseSchema.parse(
      (await request(app).get(`/api/shares/${link.id}`)).body,
    );
    expect(page.answers?.[0]?.text).toBe('₹10,000–25,000');

    const owner = await request(app)
      .get(`/api/shares/${link.id}/replies`)
      .set('X-Delete-Token', link.deleteToken);
    expect(owner.status).toBe(200);
    expect(AnswersResponseSchema.parse(owner.body).answers).toHaveLength(1);
    expect((await request(app).get(`/api/shares/${link.id}/replies`)).status).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/shares/${link.id}/replies`)
          .set('X-Delete-Token', 'x'.repeat(24))
      ).status,
    ).toBe(403);
  });

  it('replaces the set on each send, keeping the time of answers that did not change', async () => {
    const app = makeApp();
    const link = await share(app);
    const send = (answers: object[]) =>
      request(app).post(`/api/shares/${link.id}/replies`).send({ answers });
    const first = AnswersResponseSchema.parse(
      (
        await send([
          { questionId: 'q-missing-budget', text: 'Under ₹10,000', choice: 0 },
          { questionId: 'q-unclear-deadline', text: 'End of March' },
        ])
      ).body,
    );
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = AnswersResponseSchema.parse(
      (
        await send([
          { questionId: 'q-missing-budget', text: 'Under ₹10,000', choice: 0 },
          { questionId: 'q-unclear-deadline', text: 'Mid April' },
        ])
      ).body,
    );
    expect(second.answers[0]!.at).toBe(first.answers[0]!.at);
    expect(second.answers[1]!.at).not.toBe(first.answers[1]!.at);
    // A choice the question doesn't have is dropped; the words stay.
    const odd = AnswersResponseSchema.parse(
      (await send([{ questionId: 'q-unclear-deadline', text: 'Soon', choice: 3 }])).body,
    );
    expect(odd.answers).toEqual([expect.not.objectContaining({ choice: expect.anything() })]);
  });

  it('refuses answers that are malformed, too many, too long or for another brief', async () => {
    const app = makeApp();
    const link = await share(app);
    const send = (body: object) => request(app).post(`/api/shares/${link.id}/replies`).send(body);
    expect((await send({ answers: 'yes' })).status).toBe(400);
    expect(
      (await send({ answers: [{ questionId: 'q-missing-budget', text: '   ' }] })).status,
    ).toBe(400);
    expect(
      (await send({ answers: [{ questionId: 'q-missing-budget', text: 'x'.repeat(501) }] })).status,
    ).toBe(400);
    const many = Array.from({ length: 21 }, (_, i) => ({ questionId: `q-${i}`, text: 'yes' }));
    expect((await send({ answers: many })).status).toBe(400);
    const twice = [
      { questionId: 'q-missing-budget', text: 'a' },
      { questionId: 'q-missing-budget', text: 'b' },
    ];
    expect((await send({ answers: twice })).status).toBe(400);
    expect((await send({ answers: [{ questionId: 'open-also', text: 'ok' }] })).status).toBe(400);
    expect((await send({ answers: [{ questionId: 'q-other', text: 'ok' }] })).status).toBe(400);
    const huge = {
      answers: [{ questionId: 'q-missing-budget', text: 'ok' }],
      pad: 'x'.repeat(20_000),
    };
    expect((await send(huge)).status).toBe(413);
    expect(
      (await request(app).post('/api/shares/abcdefghijkl/replies').send({ answers: [] })).status,
    ).toBe(404);
  });

  it('stops taking answers once the link is revoked or expired', async () => {
    const store = memoryShareStore();
    const app = makeApp(store);
    const link = await share(app);
    await request(app).delete(`/api/shares/${link.id}`).set('X-Delete-Token', link.deleteToken);
    const answers = [{ questionId: 'q-missing-budget', text: 'Under ₹10,000' }];
    expect(
      (await request(app).post(`/api/shares/${link.id}/replies`).send({ answers })).status,
    ).toBe(410);
    await store.create({
      _id: 'expiredLink2',
      snapshot: asking,
      deleteTokenHash: '0'.repeat(64),
      createdAt: new Date(Date.now() - 8 * 86_400_000),
      expiresAt: new Date(Date.now() - 86_400_000),
    });
    expect(
      (await request(app).post('/api/shares/expiredLink2/replies').send({ answers })).status,
    ).toBe(410);
  });

  it('limits how often answers can be sent', async () => {
    const app = makeApp(memoryShareStore(), { RATE_LIMIT_REPLIES_PER_HOUR: '2' });
    const link = await share(app);
    const send = () =>
      request(app)
        .post(`/api/shares/${link.id}/replies`)
        .send({ answers: [{ questionId: 'q-missing-budget', text: 'Under ₹10,000' }] });
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);
    const limited = await send();
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
  });

  it('says answers are unavailable when no database is configured', async () => {
    const app = makeApp(null);
    const res = await request(app)
      .post('/api/shares/abcdefghijkl/replies')
      .send({ answers: [{ questionId: 'q-missing-budget', text: 'ok' }] });
    expect(res.status).toBe(503);
  });
});
