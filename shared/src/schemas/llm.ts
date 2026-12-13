/**
 * What the AI is allowed to return. Every model output is parsed with these before anything else happens.
 * Shapes are strict; lengths are trimmed rather than rejected (a too-long statement is cut, not retried).
 * Optional fields accept null too, because strict JSON-schema providers send null for "not set".
 */
import { z } from 'zod';
import { PointKindSchema, ProjectTypeIdSchema } from './analysis';

const text = (max: number) => z.string().transform((value) => value.trim().slice(0, max));
const optionalText = z
  .string()
  .nullish()
  .transform((value) => (value?.trim() ? value.trim() : undefined));
const capped = <T extends z.ZodType>(item: T, max: number) =>
  z.array(item).transform((items) => items.slice(0, max));

/** What kind of vagueness the AI saw in a phrase. Taste and tone can't be settled by the readers agreeing. */
export const VAGUE_CATEGORIES = [
  'taste',
  'tone',
  'quantity',
  'time',
  'money',
  'reference',
  'other',
] as const;
export type VagueCategory = (typeof VAGUE_CATEGORIES)[number];

export const ExtractionOutputSchema = z.object({
  isProjectRequest: z.boolean(),
  injectionDetected: z.boolean(),
  projectTypes: capped(
    z.object({
      type: ProjectTypeIdSchema.catch('other'),
      confidence: z.number().transform((n) => Math.min(1, Math.max(0, n))),
    }),
    3,
  ),
  points: capped(
    z.object({
      statement: text(140),
      quote: text(300),
      messageId: optionalText,
      contextMessageId: optionalText,
      slotId: text(40),
      kind: PointKindSchema.catch('other'),
      vague: z.boolean(),
    }),
    40,
  ),
  vaguePhrases: capped(
    z.object({
      phrase: text(80),
      reason: text(100),
      messageId: optionalText,
      // Optional on purpose: a missing or unknown category is read as "other", never a failed answer.
      category: z
        .enum(VAGUE_CATEGORIES)
        .nullish()
        .catch(null)
        .transform((value) => value ?? 'other'),
    }),
    10,
  ),
  likeReferences: capped(
    z.object({ reference: text(60), quote: text(300), messageId: optionalText }),
    5,
  ),
  contradictions: capped(
    z.object({ quoteA: text(300), quoteB: text(300), note: text(120), slotId: optionalText }),
    5,
  ),
  inclusions: capped(
    z.object({ itemId: text(40), stance: z.enum(['included', 'excluded']), quote: text(300) }),
    12,
  ),
});

export const ReaderOutputSchema = z.object({
  readings: z.array(z.object({ phraseId: z.string(), interpretation: z.string() })),
});

export type ExtractionOutput = z.infer<typeof ExtractionOutputSchema>;
