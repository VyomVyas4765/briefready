/** Schemas for the engine's data files in /data, so a typo there fails loudly instead of silently. */
import { z } from 'zod';
import { ProjectTypeIdSchema, WhoDecidesSchema } from '../schemas/analysis';

export const SlotSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().min(1),
  weight: z.number().int().min(1).max(5),
  whoDecides: WhoDecidesSchema,
  question: z.string().min(1),
  options: z.array(z.string()).max(5),
  allowOther: z.boolean(),
  coverageHints: z.array(z.string()).optional(),
  materials: z.array(z.string()).optional(),
});

export const ProjectTypeSchema = z.object({
  id: ProjectTypeIdSchema,
  label: z.string().min(1),
  typeKeywords: z.array(z.string()),
  signalKeywords: z.array(z.string()),
  core: z.array(z.string()),
  extra: z.array(z.string()),
  commonPages: z.array(z.string()),
  deliverables: z.array(z.string()),
  inclusions: z.array(z.string()),
});

export const DecisionMapsSchema = z.object({
  version: z.number().int(),
  notes: z.string().optional(),
  slots: z.record(z.string(), SlotSchema),
  projectTypes: z.array(ProjectTypeSchema),
});

export const LoadedWordSchema = z.object({
  id: z.string().min(1),
  terms: z.array(z.string().min(1)).min(1),
  category: z.string().min(1),
  why: z.string().min(1),
  ask: z.string().min(1),
  commonReadings: z.array(z.string()).min(2),
  slotHint: z.string().optional(),
  statementTemplate: z.string().optional(),
});

export const InclusionItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  included: z.array(z.string()),
  excluded: z.array(z.string()),
  slotIds: z.array(z.string()),
  excludedMeans: z.enum(['client_provides', 'not_needed']),
});

export const LexiconSchema = z.object({
  version: z.number().int(),
  notes: z.string().optional(),
  loadedWords: z.array(LoadedWordSchema),
  urgency: z.array(z.string()),
  vagueBudget: z.array(z.string()),
  vagueQuantities: z.array(z.string()),
  openEnded: z.array(z.string()),
  requestSignals: z.array(z.string()),
  festivals: z.array(z.string()),
  pageNames: z.array(z.object({ name: z.string(), variants: z.array(z.string()).min(1) })),
  features: z.array(z.object({ id: z.string(), label: z.string(), terms: z.array(z.string()) })),
  platforms: z.array(z.string()),
  brands: z.array(z.string()),
  likeAspects: z.array(z.string()).max(5),
  likeExclusions: z.array(z.string()),
  thirdParty: z.array(z.string()),
  patterns: z.object({
    likeRefBefore: z.string(),
    likeRefAfter: z.string(),
    clone: z.string(),
    unlimitedRevisions: z.string(),
    injection: z.array(z.string()),
    money: z.string(),
    moneyRange: z.string(),
    duration: z.string(),
    dateExplicit: z.string(),
    relativeDate: z.string(),
    quantityUnit: z.string(),
    agreement: z.string(),
    approval: z.string(),
    nonDeadlineDuration: z.string(),
  }),
  inclusions: z.array(InclusionItemSchema),
  stopwords: z.array(z.string()),
  numberWords: z.record(z.string(), z.number()),
  unitSlots: z.record(z.string(), z.string()),
  keyboardMash: z.array(z.string()),
  greetings: z.array(z.string()),
  startWords: z.array(z.string()),
});

export type Slot = z.infer<typeof SlotSchema>;
export type ProjectType = z.infer<typeof ProjectTypeSchema>;
export type DecisionMaps = z.infer<typeof DecisionMapsSchema>;
export type LoadedWord = z.infer<typeof LoadedWordSchema>;
export type InclusionItem = z.infer<typeof InclusionItemSchema>;
export type Lexicon = z.infer<typeof LexiconSchema>;
