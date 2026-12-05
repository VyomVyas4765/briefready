/** Read-only share links: a snapshot of the composed brief, stored for 7 days. */
import { z } from 'zod';
import { BriefDocSchema } from './brief';

/** Unguessable 12-character nanoid. */
export const ShareIdSchema = z.string().regex(/^[A-Za-z0-9_-]{12}$/, 'Invalid share id');

/** The rendered brief. Never contains the raw text or the mask map. */
export const SharedBriefSchema = BriefDocSchema.extend({
  createdAt: z.iso.datetime(),
  engineVersion: z.string().min(1),
});

export const CreateShareRequestSchema = z.object({ snapshot: SharedBriefSchema });

export const CreateShareResponseSchema = z.object({
  id: ShareIdSchema,
  url: z.url(),
  /** 24-character nanoid; only its SHA-256 hash is stored. */
  deleteToken: z.string().length(24),
  expiresAt: z.iso.datetime(),
});

export const GetShareResponseSchema = z.object({
  snapshot: SharedBriefSchema,
  expiresAt: z.iso.datetime(),
});
