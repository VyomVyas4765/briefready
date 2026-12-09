/**
 * Read-only share links (docs/02 §5): create, open, revoke. A link is a snapshot of the composed brief,
 * kept for SHARE_TTL_DAYS and then deleted by the database.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  CreateShareRequestSchema,
  ShareIdSchema,
  type CreateShareResponse,
  type GetShareResponse,
} from '@briefready/shared';
import type { Env } from '../env';
import type { Logger } from '../logger';
import { hashToken, type ShareStore } from '../shares/store';

/** URL-safe random id of `length` characters (nanoid's alphabet). */
function randomId(length: number): string {
  return randomBytes(Math.ceil((length * 3) / 4) + 2)
    .toString('base64url')
    .slice(0, length);
}

export function sharesRouter(env: Env, logger: Logger, store: ShareStore | null): Router {
  const router = Router();
  const unavailable = (res: express.Response) =>
    res.status(503).json({
      error: 'shares_unavailable',
      message: "Couldn't create a link right now. Your brief is safe on this device.",
    });

  const limiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: env.RATE_LIMIT_SHARES_PER_HOUR,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res, _next, options) => {
      res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
      res
        .status(429)
        .json({ error: 'rate_limited', message: 'Too many links for now. Try again later.' });
    },
  });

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
    if (!ShareIdSchema.safeParse(req.params.id).success) {
      res.status(404).json({ error: 'not_found', message: "This link doesn't exist." });
      return;
    }
    if (!store) return void unavailable(res);
    try {
      const record = await store.get(req.params.id);
      if (!record) {
        res.status(404).json({ error: 'not_found', message: "This link doesn't exist." });
        return;
      }
      if (record.revokedAt || record.expiresAt.getTime() <= Date.now()) {
        res.status(410).json({ error: 'expired', message: 'This link has expired.' });
        return;
      }
      const body: GetShareResponse = {
        snapshot: record.snapshot,
        expiresAt: record.expiresAt.toISOString(),
      };
      res.json(body);
    } catch (error) {
      logger.error({ err: error, requestId: res.locals.requestId }, 'share read failed');
      unavailable(res);
    }
  });

  router.delete('/shares/:id', async (req, res) => {
    const token = req.get('x-delete-token') ?? '';
    if (!ShareIdSchema.safeParse(req.params.id).success) {
      res.status(404).json({ error: 'not_found', message: "This link doesn't exist." });
      return;
    }
    if (!store) return void unavailable(res);
    try {
      const record = await store.get(req.params.id);
      if (!record) {
        res.status(404).json({ error: 'not_found', message: "This link doesn't exist." });
        return;
      }
      const expected = Buffer.from(record.deleteTokenHash, 'hex');
      const given = Buffer.from(hashToken(token), 'hex');
      if (!token || !timingSafeEqual(expected, given)) {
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

  return router;
}
