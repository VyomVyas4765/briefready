/**
 * The public Trust report: eval runs (posted by CI after each engine change) and the anonymous "Not useful"
 * counts. Nothing here contains a user's text: runs are over the fictional labelled set, and feedback is a
 * flag type (and, for loaded words, the lexicon term's id).
 */
import { z } from 'zod';

/** Every kind of flag BriefReady raises; each has a coaching tip (data/coaching.json, checked by a test). */
export const FLAG_TYPES = [
  'contradiction',
  'open_scope',
  'urgency_no_date',
  'large_scope_no_budget',
  'third_party',
  'clone',
  'unlimited_revisions',
  'injection',
  'loaded_word',
  'like_ref',
  'unclear_phrase',
] as const;
export const FlagTypeSchema = z.enum(FLAG_TYPES);

/** "Not useful" on a flag: the type only (plus the loaded word's lexicon id), never the client's words. */
export const FeedbackRequestSchema = z.object({
  flagType: FlagTypeSchema,
  lexiconTermId: z
    .string()
    .regex(/^[a-z0-9_-]{1,40}$/)
    .optional(),
});

export const FeedbackCountSchema = FeedbackRequestSchema.extend({
  count: z.number().int().nonnegative(),
});

export const TrustMetricSchema = z.object({
  key: z.string().min(1).max(40),
  label: z.string().max(80),
  /** Percent (0–100), a count, or milliseconds. */
  value: z.number(),
  unit: z.enum(['percent', 'count', 'ms']),
  /** For percentages: how many of how many. */
  hit: z.number().int().nonnegative().optional(),
  total: z.number().int().nonnegative().optional(),
  /** What counts as a pass, in words ("≥ 80%", "0", "≤ 10 s"). */
  target: z.string().max(20),
  pass: z.boolean(),
  /** Reported, with no target to pass or fail. */
  informational: z.boolean().optional(),
});

export const TrustRowSchema = z.object({
  id: z.string().min(1).max(60),
  group: z.enum(['sample', 'edge', 'case']),
  engineMode: z.enum(['full', 'rules']),
  ms: z.number().int().nonnegative(),
  passed: z.boolean(),
  /** What didn't match the labels ("band: expected not_ready, got almost (64)"). */
  failures: z.array(z.string().max(200)).max(10),
});

export const TrustRunSchema = z.object({
  at: z.iso.datetime(),
  /** The git commit the run tested. */
  commit: z
    .string()
    .regex(/^[0-9a-f]{7,40}$/)
    .optional(),
  /** The CI run, for anyone who wants to see the log. */
  runUrl: z.url().max(300).optional(),
  engineVersion: z.string().min(1).max(20),
  /** Which AI answered ("gemini+groq"). */
  ai: z.string().max(60),
  cases: z.number().int().nonnegative(),
  metrics: z.array(TrustMetricSchema).max(20),
  rows: z.array(TrustRowSchema).max(200).optional(),
});

export const TrustResponseSchema = z.object({
  /** Newest first; only the newest carries its per-case rows. */
  runs: z.array(TrustRunSchema),
  feedback: z.array(FeedbackCountSchema),
});
