/**
 * Share links (docs/02 §5): create, open, revoke. A link is a snapshot of the composed brief, kept for
 * SHARE_TTL_DAYS and then deleted by the database. The client can answer the brief's open questions through
 * the link; only the freelancer's device (holding the delete token) can read the answers back.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  CreateShareRequestSchema,
  PostAnswersRequestSchema,
  ShareIdSchema,
  type AnswersResponse,
  type BriefItem,
  type CreateShareResponse,
  type GetShareResponse,
  type ShareAnswer,
  type SharedBrief,
} from '@briefready/shared';
import type { Env } from '../env';
import type { Logger } from '../logger';
import { hashToken, type ShareRecord, type ShareStore } from '../shares/store';

/** URL-safe random id of `length` characters (nanoid's alphabet). */
function randomId(length: number): string {
  return randomBytes(Math.ceil((length * 3) / 4) + 2)
    .toString('base64url')
    .slice(0, length);
}

/** The questions a shared brief asks the client: its "Before I can quote" items. */
function askedQuestions(snapshot: SharedBrief): Map<string, BriefItem> {
  const open = snapshot.sections.find((section) => section.id === 'open');
  return new Map(
    (open?.items ?? []).filter((item) => item.question).map((item) => [item.id, item]),
  );
}

/** True when `token` is the link's delete token (compared in constant time). */
function isOwner(record: ShareRecord, token: string): boolean {
  const expected = Buffer.from(record.deleteTokenHash, 'hex');
  const given = Buffer.from(hashToken(token), 'hex');
  return token.length > 0 && expected.length === given.length && timingSafeEqual(expected, given);
}

const HOUR = 60 * 60 * 1000;

export function sharesRouter(env: Env, logger: Logger, store: ShareStore | null): Router {
  const router = Router();
  const notFound = (res: express.Response) =>
    res.status(404).json({ error: 'not_found', message: "This link doesn't exist." });
  const answersUnavailable = (res: express.Response) =>
    res.status(503).json({
      error: 'shares_unavailable',
      message: "Couldn't reach the answers right now. Try again in a moment.",
    });
  const unavailable = (res: express.Response) =>
    res.status(503).json({
      error: 'shares_unavailable',
      message: "Couldn't create a link right now. Your brief is safe on this device.",
    });

  const limit = (perHour: number, message: string) =>
    rateLimit({
      windowMs: HOUR,
      limit: perHour,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (_req, res, _next, options) => {
        res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
        res.status(429).json({ error: 'rate_limited', message });
      },
    });
  const limiter = limit(env.RATE_LIMIT_SHARES_PER_HOUR, 'Too many links for now. Try again later.');
  const answerLimiter = limit(
    env.RATE_LIMIT_REPLIES_PER_HOUR,
    'Too many answers sent for now. Try again later.',
  );
  // The freelancer's device checks each of its links every 30 seconds while the brief is open.
  const readLimiter = limit(600, 'Too many checks for now. Try again later.');

  router.post('/shares', limiter, express.json({ limit: '200kb' }), async (req, res) => {
    const parsed = CreateShareRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'bad_request', message: "That brief couldn't be read." });
      return;
    }
    if (!store) return void unavailable(res);
    const id = randomId(12);
    const deleteToken = randomId(24);
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + env.SHARE_TTL_DAYS * 24 * 60 * 60 * 1000);
    try {
      await store.create({
        _id: id,
        snapshot: parsed.data.snapshot,
        deleteTokenHash: hashToken(deleteToken),
        createdAt,
        expiresAt,
      });
    } catch (error) {
      logger.error({ err: error, requestId: res.locals.requestId }, 'share create failed');
      return void unavailable(res);
    }
    const body: CreateShareResponse = {
      id,
      url: `${env.PUBLIC_APP_URL.replace(/\/+$/, '')}/s/${id}`,
      deleteToken,
      expiresAt: expiresAt.toISOString(),
    };
    res.status(201).json(body);
  });

  router.get('/shares/:id', async (req, res) => {
    res.set('X-Robots-Tag', 'noindex');
    res.set('Cache-Control', 'no-store');
    if (!ShareIdSchema.safeParse(req.params.id).success) return void notFound(res);
    if (!store) return void unavailable(res);
    try {
      const record = await store.get(req.params.id);
      if (!record) return void notFound(res);
      if (record.revokedAt || record.expiresAt.getTime() <= Date.now()) {
        res.status(410).json({ error: 'expired', message: 'This link has expired.' });
        return;
      }
      const body: GetShareResponse = {
        snapshot: record.snapshot,
        expiresAt: record.expiresAt.toISOString(),
        ...(record.replies?.answers.length ? { answers: record.replies.answers } : {}),
      };
      res.json(body);
    } catch (error) {
      logger.error({ err: error, requestId: res.locals.requestId }, 'share read failed');
      unavailable(res);
    }
  });

  router.delete('/shares/:id', async (req, res) => {
    const token = req.get('x-delete-token') ?? '';
    if (!ShareIdSchema.safeParse(req.params.id).success) return void notFound(res);
    if (!store) return void unavailable(res);
    try {
      const record = await store.get(req.params.id);
      if (!record) return void notFound(res);
      if (!isOwner(record, token)) {
        res
          .status(403)
          .json({ error: 'forbidden', message: "That link can't be revoked from here." });
        return;
      }
      await store.revoke(req.params.id, new Date());
      res.status(204).end();
    } catch (error) {
      logger.error({ err: error, requestId: res.locals.requestId }, 'share revoke failed');
      unavailable(res);
    }
  });

  // The client's answers. Each send carries the whole set and replaces the last one; an answer that didn't
  // change keeps its time, so the freelancer's device sees only what is new. The text is masked in the
  // client's browser before it is sent, and is never logged.
  router.post(
    '/shares/:id/replies',
    answerLimiter,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const shareId = ShareIdSchema.safeParse(req.params.id);
      if (!shareId.success) return void notFound(res);
      const id = shareId.data;
      const parsed = PostAnswersRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'bad_request', message: "Those answers couldn't be read." });
        return;
      }
      if (!store) return void answersUnavailable(res);
      try {
        const record = await store.get(id);
        if (!record) return void notFound(res);
        if (record.revokedAt || record.expiresAt.getTime() <= Date.now()) {
          res.status(410).json({ error: 'expired', message: 'This link has expired.' });
          return;
        }
        const asked = askedQuestions(record.snapshot);
        if (parsed.data.answers.some((answer) => !asked.has(answer.questionId))) {
          res
            .status(400)
            .json({ error: 'bad_request', message: "One of those questions isn't in this brief." });
          return;
        }
        const earlier = new Map((record.replies?.answers ?? []).map((a) => [a.questionId, a]));
        const now = new Date();
        const answers = parsed.data.answers.map((answer): ShareAnswer => {
          const item = asked.get(answer.questionId)!;
          // A choice only stands for an option the question actually has.
          const choice =
            answer.choice !== undefined && item.options?.[answer.choice] !== undefined
              ? answer.choice
              : undefined;
          const before = earlier.get(answer.questionId);
          const same = before && before.text === answer.text && before.choice === choice;
          return {
            questionId: answer.questionId,
            question: item.question!,
            text: answer.text,
            ...(choice !== undefined ? { choice } : {}),
            at: same ? before.at : now.toISOString(),
          };
        });
        await store.setReplies(id, { answers, updatedAt: now });
        const body: AnswersResponse = {
          answers,
          updatedAt: now.toISOString(),
          questions: asked.size,
        };
        res.json(body);
      } catch (error) {
        logger.error({ err: error, requestId: res.locals.requestId }, 'answers save failed');
        answersUnavailable(res);
      }
    },
  );

  // The freelancer's device reads the answers back with the link's delete token.
  router.get('/shares/:id/replies', readLimiter, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const token = req.get('x-delete-token') ?? '';
    const shareId = ShareIdSchema.safeParse(req.params.id);
    if (!shareId.success) return void notFound(res);
    const id = shareId.data;
    if (!store) return void answersUnavailable(res);
    try {
      const record = await store.get(id);
      if (!record) return void notFound(res);
      if (!isOwner(record, token)) {
        res.status(403).json({ error: 'forbidden', message: "Those answers can't be read here." });
        return;
      }
      const body: AnswersResponse = {
        answers: record.replies?.answers ?? [],
        ...(record.replies ? { updatedAt: record.replies.updatedAt.toISOString() } : {}),
        questions: askedQuestions(record.snapshot).size,
      };
      res.json(body);
    } catch (error) {
      logger.error({ err: error, requestId: res.locals.requestId }, 'answers read failed');
      answersUnavailable(res);
    }
  });

  return router;
}
