/** API contracts: every request and response is validated against these on both sides. */
import { z } from 'zod';
import { ENGINE } from '../config';
import {
  AnalysisSchema,
  MessageRoleSchema,
  ModeSchema,
  NoticeSchema,
  ProjectTypeIdSchema,
} from './analysis';

// ── GET /api/health ──────────────────────────────────────────────────────────

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  engineVersion: z.string().min(1),
  llm: z.enum(['configured', 'missing']),
  time: z.iso.datetime(),
});

// ── POST /api/analyze (NDJSON stream) ────────────────────────────────────────

export const AnalyzeRequestSchema = z.object({
  kind: z.enum(['text', 'chat']),
  /**
   * Masked text; for chats, the transcript ("[m12] Client: …"). Text over the input limit is truncated by
   * the server (with a notice) rather than rejected; the 64 KB body limit still applies.
   */
  text: z.string().trim().min(1),
  /** Chat only, masked. */
  messages: z
    .array(z.object({ id: z.string().min(1), role: MessageRoleSchema, text: z.string() }))
    .max(ENGINE.MAX_CHAT_MESSAGES)
    .optional(),
  mode: ModeSchema,
  /** Set when the user chose a project type. */
  typeHint: ProjectTypeIdSchema.optional(),
  /** "Analyse anyway": treat the text as a project request even if it doesn't look like one. */
  forceRequest: z.boolean().optional(),
  /** Set when the browser cut the input to the limit before sending it (sizes only). */
  truncated: z
    .object({
      originalChars: z.number().int().nonnegative(),
      keptChars: z.number().int().nonnegative(),
      keptMessages: z.number().int().nonnegative().optional(),
    })
    .optional(),
  /** Chat only: voice notes, images and other attachments the browser skipped (counts only). */
  mediaSkipped: z
    .object({
      audio: z.number().int().nonnegative(),
      image: z.number().int().nonnegative(),
      video: z.number().int().nonnegative(),
      document: z.number().int().nonnegative(),
      other: z.number().int().nonnegative(),
    })
    .optional(),
});

export const AnalyzeStageSchema = z.enum(['extract', 'verify', 'readers', 'cluster', 'derive']);

export const AnalyzeErrorCodeSchema = z.enum([
  'llm_unavailable',
  'rate_limited',
  'timeout',
  'invalid_output',
  'bad_request',
  'internal',
]);

export const AnalyzeEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('accepted'),
    analysisId: z.string().min(1),
    engineVersion: z.string().min(1),
    cached: z.boolean(),
  }),
  z.object({
    type: z.literal('stage'),
    stage: AnalyzeStageSchema,
    status: z.enum(['started', 'done', 'failed']),
  }),
  /** Shallow-merged by key; arrays replace. */
  z.object({ type: z.literal('patch'), data: AnalysisSchema.partial() }),
  z.object({ type: z.literal('notice'), notice: NoticeSchema }),
  /** The authoritative final document (never carries raw text or the mask map). */
  z.object({ type: z.literal('done'), analysis: AnalysisSchema }),
  z.object({
    type: z.literal('error'),
    code: AnalyzeErrorCodeSchema,
    message: z.string(),
    fallback: z.literal('rules'),
  }),
]);

// ── Errors before a stream starts (and for non-stream routes) ────────────────

export const ApiErrorSchema = z.object({
  error: z.enum([
    'bad_request',
    'forbidden',
    'not_found',
    'gone',
    'payload_too_large',
    'rate_limited',
    'internal',
  ]),
  message: z.string(),
});
