/**
 * The composed brief: what exports, the PDF and shared links render. Two audiences: the client version (what
 * a freelancer sends: scope, open questions, sign-off, next step) and the internal one (the full analysis).
 */
import { z } from 'zod';

export const BriefSectionIdSchema = z.enum([
  'summary',
  'original',
  'confirmed',
  'unclear',
  'missing',
  'checklist',
  'questions',
  'materials',
  'inclusions',
  'assumptions',
  'notes',
  // Client version
  'understood',
  'scope',
  'open',
  'signoff',
  'nextStep',
]);

export const BriefTagSchema = z.enum([
  'Confirmed',
  'Unclear',
  'Missing',
  'To be confirmed',
  'Assumption',
  'Later',
]);

export const BriefItemSchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  tag: BriefTagSchema.optional(),
  quote: z.string().optional(),
  detail: z.string().optional(),
  options: z.array(z.string()).optional(),
  checked: z.boolean().optional(),
  /** Client version: the question for an open topic. */
  question: z.string().optional(),
  /** Client version: what the client is asked to send for this topic. */
  send: z.string().optional(),
  /** Client version: the client may answer in their own words, not only pick an option. */
  allowOther: z.boolean().optional(),
});

export const BriefSectionSchema = z.object({
  id: BriefSectionIdSchema,
  heading: z.string(),
  text: z.string().optional(),
  items: z.array(BriefItemSchema).optional(),
});

export const BriefDocSchema = z.object({
  /** `client`: safe to send. `internal`: the full analysis, for the freelancer only. */
  audience: z.enum(['client', 'internal']).optional(),
  /** The client version's language; absent means English. */
  locale: z.enum(['en', 'hi']).optional(),
  title: z.string(),
  statusLine: z.string(),
  preparedBy: z.string().optional(),
  date: z.string(),
  sections: z.array(BriefSectionSchema),
});
