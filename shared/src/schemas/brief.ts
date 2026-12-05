/** The composed brief: what exports, the PDF and shared links render. */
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
]);

export const BriefTagSchema = z.enum([
  'Confirmed',
  'Unclear',
  'Missing',
  'To be confirmed',
  'Assumption',
]);

export const BriefItemSchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  tag: BriefTagSchema.optional(),
  quote: z.string().optional(),
  detail: z.string().optional(),
  options: z.array(z.string()).optional(),
  checked: z.boolean().optional(),
});

export const BriefSectionSchema = z.object({
  id: BriefSectionIdSchema,
  heading: z.string(),
  text: z.string().optional(),
  items: z.array(BriefItemSchema).optional(),
});

export const BriefDocSchema = z.object({
  title: z.string(),
  statusLine: z.string(),
  preparedBy: z.string().optional(),
  date: z.string(),
  sections: z.array(BriefSectionSchema),
});
