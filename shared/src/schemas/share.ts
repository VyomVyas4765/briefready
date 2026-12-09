/**
 * Share links: a snapshot of the composed brief, stored for 7 days. The client can answer its open questions
 * on the page; the answers are stored with the link (and expire with it) until the freelancer's device
 * fetches them.
 */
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

/** Answers per link: at most this many, each at most this long (characters). */
export const SHARE_ANSWER_LIMITS = { answers: 20, chars: 500 } as const;

/** One answer as the client's page sends it: the text shown on the option they picked, or their own words. */
export const ShareAnswerInputSchema = z.object({
  questionId: z.string().min(1).max(80),
  text: z.string().trim().min(1).max(SHARE_ANSWER_LIMITS.chars),
  /** Which option they picked (position in the question's options). */
  choice: z.number().int().min(0).max(9).optional(),
});

/** The client's whole set of answers; sending again replaces it (they can change answers until it expires). */
export const PostAnswersRequestSchema = z.object({
  answers: z
    .array(ShareAnswerInputSchema)
    .max(SHARE_ANSWER_LIMITS.answers)
    .refine((list) => new Set(list.map((a) => a.questionId)).size === list.length, {
      message: 'One answer per question',
    }),
});

/** A stored answer: the question as the client saw it, and when this answer was given. */
export const ShareAnswerSchema = ShareAnswerInputSchema.extend({
  question: z.string(),
  at: z.iso.datetime(),
});

export const AnswersResponseSchema = z.object({
  answers: z.array(ShareAnswerSchema),
  updatedAt: z.iso.datetime().optional(),
  /** How many questions the shared brief asked. */
  questions: z.number().int().nonnegative(),
});

export const GetShareResponseSchema = z.object({
  snapshot: SharedBriefSchema,
  expiresAt: z.iso.datetime(),
  /** What the client already sent, so the page shows it (and they can change it). */
  answers: z.array(ShareAnswerSchema).optional(),
});
