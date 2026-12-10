/**
 * The canonical data model. Every type in `types.ts` is inferred from these schemas, so the schema is the
 * single source of truth for what an analysis (and therefore a brief) looks like.
 */
import { z } from 'zod';

// ── Enums ────────────────────────────────────────────────────────────────────

export const ProjectTypeIdSchema = z.enum([
  'website',
  'web_app',
  'mobile_app',
  'ecommerce',
  'branding',
  'social_media',
  'other',
]);
export const ModeSchema = z.enum(['freelancer', 'client']);
export const EngineModeSchema = z.enum(['full', 'rules']);
export const PointStatusSchema = z.enum(['confirmed', 'unclear', 'assumption']);
/** Who produced a point: the AI, the rules, the user, or the client's own answer through a share link. */
export const OriginSchema = z.enum(['ai', 'rules', 'user', 'client']);
export const WhoDecidesSchema = z.enum(['client', 'freelancer', 'both']);
export const ImpactSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);
export const PointKindSchema = z.enum([
  'deliverable',
  'feature',
  'page',
  'content',
  'style',
  'reference',
  'deadline',
  'budget',
  'platform',
  'audience',
  'goal',
  'constraint',
  'inclusion',
  'exclusion',
  'other',
]);
export const MessageRoleSchema = z.enum(['client', 'freelancer', 'other']);
export const MediaKindSchema = z.enum(['image', 'audio', 'video', 'document', 'sticker', 'other']);

// ── Text positions ───────────────────────────────────────────────────────────

const offset = z.number().int().nonnegative();

/** Character offsets into `input.masked`, end-exclusive. */
export const SpanSchema = z
  .object({ start: offset, end: offset })
  .refine((span) => span.end >= span.start, { message: 'Span end must not be before its start' });

// ── Input ────────────────────────────────────────────────────────────────────

/** A region of an image: [top, left, bottom, right], each 0–1000 of the image's height or width. */
export const BoxSchema = z.tuple([
  z.number().min(0).max(1000),
  z.number().min(0).max(1000),
  z.number().min(0).max(1000),
  z.number().min(0).max(1000),
]);

export const SourceMessageSchema = z.object({
  id: z.string().min(1),
  /** Masked label, e.g. "[NAME_1]" or "You". */
  sender: z.string(),
  role: MessageRoleSchema,
  /** Raw timestamp text from the export. */
  at: z.string().optional(),
  /** Masked message text. */
  text: z.string(),
  media: MediaKindSchema.optional(),
  deleted: z.boolean().optional(),
  /** Position of `text` inside the masked transcript. */
  span: SpanSchema.optional(),
  /** Voice notes: where this part is in the recording (milliseconds). */
  startMs: offset.optional(),
  endMs: offset.optional(),
  /** Screenshots: which image (0-based) and the bubble's box on it, [top, left, bottom, right] in 0–1000. */
  image: offset.optional(),
  box: BoxSchema.optional(),
});

const count = z.number().int().nonnegative();

/** A client's answer to one question, sent through a share link and applied to the brief. */
export const ReplySchema = z.object({
  id: z.string().min(1),
  /** The question it answers (the id in the brief that was shared). */
  questionId: z.string().min(1),
  /** The question as the client saw it, so a "yes" can be read next to it. */
  question: z.string(),
  /** Masked answer text. */
  text: z.string().min(1),
  /** The option the client picked (its position in the question's options), if they picked one. */
  choice: z.number().int().nonnegative().optional(),
  at: z.iso.datetime(),
});

export const AnalysisInputSchema = z.object({
  kind: z.enum(['text', 'chat']),
  /** Exactly what the server saw. */
  masked: z.string(),
  /** Device only: never sent to the server, never shared. */
  raw: z.string().optional(),
  /** Device only: mask token → original value. */
  maskMap: z.record(z.string(), z.string()).optional(),
  messages: z.array(SourceMessageSchema).optional(),
  clientSender: z.string().optional(),
  truncated: z
    .object({ originalChars: count, keptChars: count, keptMessages: count.optional() })
    .optional(),
  mediaSkipped: z
    .object({ audio: count, image: count, video: count, document: count, other: count })
    .optional(),
  /** Client answers applied to this brief (quotes with a `replyId` point into these). */
  replies: z.array(ReplySchema).optional(),
  /**
   * Device only: the request came from a voice note or screenshots, kept on this device (IndexedDB) and played
   * or shown beside the transcript.
   */
  media: z
    .object({
      kind: z.enum(['audio', 'images']),
      /** Images, or 1 for a voice note. */
      count: count,
      durationMs: count.optional(),
    })
    .optional(),
});

// ── Points ───────────────────────────────────────────────────────────────────

export const QuoteSchema = z.object({
  /** The exact source text (a tolerant match replaces it with the real span's text). */
  text: z.string().min(1),
  span: SpanSchema,
  messageId: z.string().optional(),
  /** Freelancer message that a client's "yes" refers to. */
  contextMessageId: z.string().optional(),
  /** A client's answer (`input.replies`) this quote comes from: the span is then inside that answer's text. */
  replyId: z.string().optional(),
  match: z.enum(['exact', 'normalized', 'fuzzy']),
});

export const ReadingSchema = z.object({
  text: z.string().min(1),
  count: z.number().int().nonnegative(),
});

export const AmbiguitySchema = z.object({
  phrase: z.string().min(1),
  span: SpanSchema.optional(),
  /** How many readers answered. */
  readers: z.number().int().min(0).max(4),
  /** Clusters of interpretations, largest first. */
  readings: z.array(ReadingSchema),
  clusters: z.number().int().nonnegative(),
  /** In nats. */
  entropy: z.number().nonnegative(),
  normalizedEntropy: z.number().min(0).max(1),
  method: z.enum(['embedding', 'lexical', 'lexicon']),
  severity: z.enum(['none', 'medium', 'high']),
});

export const PointSchema = z
  .object({
    id: z.string().min(1),
    statement: z.string(),
    /** Set when edited; the edit guard compares against the quotes. */
    originalStatement: z.string().optional(),
    status: PointStatusSchema,
    kind: PointKindSchema,
    /** Decision-map slot id, or 'other'. */
    slotId: z.string().min(1),
    quotes: z.array(QuoteSchema),
    origin: OriginSchema,
    grounding: z.enum(['verified', 'quote-as-statement', 'unsupported']),
    vague: z.boolean().optional(),
    ambiguity: AmbiguitySchema.optional(),
    whoDecides: WhoDecidesSchema,
    impact: ImpactSchema,
    /** Risk flag ids. */
    flags: z.array(z.string()),
    edited: z.boolean().optional(),
    /** User note, e.g. "agreed on call". */
    note: z.string().optional(),
  })
  .refine((point) => point.status === 'assumption' || point.quotes.length > 0, {
    message: 'Confirmed and unclear points need at least one quote',
    path: ['quotes'],
  });

// ── Missing, questions, highlights ───────────────────────────────────────────

export const MissingItemSchema = z.object({
  id: z.string().min(1),
  slotId: z.string().min(1),
  label: z.string(),
  why: z.string(),
  whoDecides: WhoDecidesSchema,
  impact: ImpactSchema,
  tier: z.enum(['core', 'extra']),
});

export const QuestionSchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  options: z.array(z.string()).max(5),
  allowOther: z.boolean(),
  source: z.object({
    type: z.enum(['unclear', 'missing', 'contradiction', 'like', 'user']),
    refId: z.string(),
  }),
  slotId: z.string().min(1),
  /** Ranking score. */
  impact: z.number().nonnegative(),
  /** 1-based. */
  rank: z.number().int().positive(),
  /** True for the top 7. */
  visible: z.boolean(),
  edited: z.boolean().optional(),
  /** Client mode only ("Improve my request"). */
  answer: z.string().optional(),
});

export const HighlightSchema = z.object({
  span: SpanSchema,
  kind: z.enum([
    'loaded',
    'urgency',
    'open_scope',
    'like_ref',
    'money',
    'date',
    'quantity',
    'injection',
  ]),
  termId: z.string().optional(),
});

// ── Review aids ──────────────────────────────────────────────────────────────

export const LoadedWordHitSchema = z.object({
  id: z.string().min(1),
  term: z.string(),
  span: SpanSchema,
  why: z.string(),
  ask: z.string(),
  slotId: z.string().optional(),
});

export const InclusionStateSchema = z.object({
  itemId: z.string().min(1),
  label: z.string(),
  state: z.enum(['included', 'excluded', 'not_mentioned']),
  quote: QuoteSchema.optional(),
});

export const LikeRefSchema = z.object({
  id: z.string().min(1),
  reference: z.string(),
  quote: QuoteSchema,
  aspects: z.array(z.string()),
  questionId: z.string().optional(),
});

export const ContradictionSchema = z.object({
  id: z.string().min(1),
  a: QuoteSchema,
  b: QuoteSchema,
  note: z.string(),
  slotId: z.string().optional(),
  source: z.enum(['ai', 'rules']),
});

export const RiskFlagSchema = z.object({
  id: z.string().min(1),
  kind: z.enum([
    'contradiction',
    'open_scope',
    'urgency_no_date',
    'large_scope_no_budget',
    'third_party',
    'clone',
    'unlimited_revisions',
    'injection',
  ]),
  severity: z.enum(['low', 'medium', 'high']),
  /** One neutral line. */
  message: z.string(),
  /** "Why this was flagged". */
  why: z.string(),
  quote: QuoteSchema.optional(),
});

export const AidsSchema = z.object({
  loadedWords: z.array(LoadedWordHitSchema),
  inclusions: z.array(InclusionStateSchema),
  likeRefs: z.array(LikeRefSchema),
  contradictions: z.array(ContradictionSchema),
  risks: z.array(RiskFlagSchema),
  /** Gap Simulator phrases the readers agreed on. */
  agreedPhrases: z.array(z.object({ phrase: z.string(), reading: z.string() })),
});

// ── Brief tools ──────────────────────────────────────────────────────────────

export const MaterialSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  slotId: z.string().min(1),
  state: z.enum(['needed', 'client_will_send', 'freelancer_provides']),
});

export const ReadinessSchema = z.object({
  score: z.number().int().min(0).max(100).nullable(),
  band: z.enum(['not_ready', 'almost', 'ready', 'not_applicable']),
  drivers: z.array(
    z.object({
      label: z.string(),
      gain: z.number(),
      questionId: z.string().optional(),
      slotId: z.string().min(1),
    }),
  ),
});

export const SitemapNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  status: z.enum(['confirmed', 'suggested']),
  get children() {
    return z.array(SitemapNodeSchema);
  },
});

export const ChecklistItemSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  status: z.enum(['confirmed', 'to_be_confirmed']),
  done: z.boolean(),
  refId: z.string().optional(),
  origin: OriginSchema,
  /** The user changed the label of a generated item; the new label survives re-derivation. */
  edited: z.boolean().optional(),
});

export const NoticeSchema = z.object({
  id: z.string().min(1),
  kind: z.enum([
    'rules_mode',
    'truncated',
    'media_skipped',
    'injection_ignored',
    'not_a_request',
    'very_short',
    'ready',
    'mixed_types',
    'partial_readers',
    'sample',
  ]),
  message: z.string(),
});

// ── Changes from client answers ──────────────────────────────────────────────

/** What one applied answer changed, with everything needed to undo it. */
export const ChangeSchema = z.object({
  id: z.string().min(1),
  at: z.iso.datetime(),
  replyId: z.string().min(1),
  questionId: z.string().min(1),
  /** One line, e.g. 'Confirmed: Live before 30 September 2027 (Navratri)'. */
  summary: z.string(),
  /** The points as they were before (changed or removed ones). */
  before: z.array(PointSchema),
  /** Ids of points the answer added. */
  added: z.array(z.string()),
  /** Point order before the change, so Undo puts removed points back in place. */
  order: z.array(z.string()).optional(),
  /** The answered question, if it had to be taken out (edited or added by the user). */
  questions: z.array(QuestionSchema).optional(),
  /** Contradictions the answer settled. */
  contradictions: z.array(ContradictionSchema).optional(),
});

// ── Agreed scope (the scope-creep guard) ─────────────────────────────────────

export const ScopeItemSchema = z.object({
  id: z.string().min(1),
  /** Shown as the user saw it (device only, like the original text). */
  statement: z.string(),
  slotId: z.string().min(1),
  kind: PointKindSchema,
  quote: z.string().optional(),
  source: z.enum(['request', 'message']),
});

/** One version of the agreed scope: the first when the user marks it agreed, then one per accepted change. */
export const ScopeVersionSchema = z.object({
  id: z.string().min(1),
  at: z.iso.datetime(),
  label: z.string(),
  items: z.array(ScopeItemSchema),
});

// ── The analysis (which is also the brief document) ──────────────────────────

export const ProjectTypeGuessSchema = z.object({
  id: ProjectTypeIdSchema,
  confidence: z.number().min(0).max(1),
  source: OriginSchema,
});

export const AnalysisSchema = z.object({
  id: z.string().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  engineVersion: z.string().min(1),
  engineMode: EngineModeSchema,
  mode: ModeSchema,
  title: z.string(),
  input: AnalysisInputSchema,
  projectTypes: z.array(ProjectTypeGuessSchema),
  isProjectRequest: z.boolean(),
  injectionDetected: z.boolean(),
  highlights: z.array(HighlightSchema),
  points: z.array(PointSchema),
  missing: z.array(MissingItemSchema),
  questions: z.array(QuestionSchema),
  aids: AidsSchema,
  materials: z.array(MaterialSchema),
  readiness: ReadinessSchema,
  sitemap: SitemapNodeSchema.optional(),
  checklist: z.array(ChecklistItemSchema),
  /** Free-text brief notes. */
  notes: z.string().optional(),
  /** Set when the user edits the summary. */
  summaryOverride: z.string().optional(),
  /** The client version's closing "next step", when the user rewrote it. */
  nextStep: z.string().optional(),
  /** Slots the user marked "Not needed": hidden from Missing, questions and readiness. */
  dismissedSlots: z.array(z.string()).optional(),
  /** Generated questions the user deleted, so re-derivation doesn't bring them back. */
  removedQuestions: z.array(z.string()).optional(),
  /** Generated checklist items the user deleted. */
  removedChecklist: z.array(z.string()).optional(),
  /** Client answers applied through share links, oldest first; each can be undone. */
  changes: z.array(ChangeSchema).optional(),
  /** Client answers the user chose not to apply. */
  skippedReplies: z.array(z.string()).optional(),
  /** Flags (risks, loaded words, references…) the user marked "Not useful": hidden in this brief. */
  hiddenFlags: z.array(z.string()).optional(),
  /** The agreed scope's versions, oldest first; the last is what a new message is checked against. */
  scopeVersions: z.array(ScopeVersionSchema).optional(),
  notices: z.array(NoticeSchema),
  isSample: z.boolean().optional(),
  /** Milliseconds per stage. */
  timings: z.record(z.string(), z.number()).optional(),
});
