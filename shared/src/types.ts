/** Canonical types, all inferred from the Zod schemas so the two can never drift apart. */
import type { z } from 'zod';
import type * as A from './schemas/analysis';
import type * as Api from './schemas/api';
import type * as B from './schemas/brief';
import type * as M from './schemas/media';
import type * as S from './schemas/share';
import type * as T from './schemas/trust';

export type ProjectTypeId = z.infer<typeof A.ProjectTypeIdSchema>;
export type Mode = z.infer<typeof A.ModeSchema>;
export type PointStatus = z.infer<typeof A.PointStatusSchema>;
export type Origin = z.infer<typeof A.OriginSchema>;
export type WhoDecides = z.infer<typeof A.WhoDecidesSchema>;
export type Impact = z.infer<typeof A.ImpactSchema>;
export type PointKind = z.infer<typeof A.PointKindSchema>;
export type MessageRole = z.infer<typeof A.MessageRoleSchema>;
export type MediaKind = z.infer<typeof A.MediaKindSchema>;

export type Span = z.infer<typeof A.SpanSchema>;
export type Box = z.infer<typeof A.BoxSchema>;
export type SourceMessage = z.infer<typeof A.SourceMessageSchema>;
export type AnalysisInput = z.infer<typeof A.AnalysisInputSchema>;
export type Reply = z.infer<typeof A.ReplySchema>;
export type Quote = z.infer<typeof A.QuoteSchema>;
export type Reading = z.infer<typeof A.ReadingSchema>;
export type Ambiguity = z.infer<typeof A.AmbiguitySchema>;
export type Point = z.infer<typeof A.PointSchema>;
export type MissingItem = z.infer<typeof A.MissingItemSchema>;
export type Question = z.infer<typeof A.QuestionSchema>;
export type Highlight = z.infer<typeof A.HighlightSchema>;
export type LoadedWordHit = z.infer<typeof A.LoadedWordHitSchema>;
export type InclusionState = z.infer<typeof A.InclusionStateSchema>;
export type LikeRef = z.infer<typeof A.LikeRefSchema>;
export type Contradiction = z.infer<typeof A.ContradictionSchema>;
export type RiskFlag = z.infer<typeof A.RiskFlagSchema>;
export type Aids = z.infer<typeof A.AidsSchema>;
export type Material = z.infer<typeof A.MaterialSchema>;
export type Readiness = z.infer<typeof A.ReadinessSchema>;
export type SitemapNode = z.infer<typeof A.SitemapNodeSchema>;
export type ChecklistItem = z.infer<typeof A.ChecklistItemSchema>;
export type Notice = z.infer<typeof A.NoticeSchema>;
export type ProjectTypeGuess = z.infer<typeof A.ProjectTypeGuessSchema>;
export type Change = z.infer<typeof A.ChangeSchema>;
export type ScopeItemData = z.infer<typeof A.ScopeItemSchema>;
export type ScopeVersionData = z.infer<typeof A.ScopeVersionSchema>;
export type Analysis = z.infer<typeof A.AnalysisSchema>;

export type BriefItem = z.infer<typeof B.BriefItemSchema>;
export type BriefSection = z.infer<typeof B.BriefSectionSchema>;
export type BriefDoc = z.infer<typeof B.BriefDocSchema>;

export type HealthResponse = z.infer<typeof Api.HealthResponseSchema>;
export type AnalyzeRequest = z.infer<typeof Api.AnalyzeRequestSchema>;
export type AnalyzeStage = z.infer<typeof Api.AnalyzeStageSchema>;
export type AnalyzeEvent = z.infer<typeof Api.AnalyzeEventSchema>;
export type ApiError = z.infer<typeof Api.ApiErrorSchema>;

export type SharedBrief = z.infer<typeof S.SharedBriefSchema>;
export type CreateShareResponse = z.infer<typeof S.CreateShareResponseSchema>;
export type GetShareResponse = z.infer<typeof S.GetShareResponseSchema>;
export type ShareAnswerInput = z.infer<typeof S.ShareAnswerInputSchema>;
export type ShareAnswer = z.infer<typeof S.ShareAnswerSchema>;
export type AnswersResponse = z.infer<typeof S.AnswersResponseSchema>;

export type TranscriptSegment = z.infer<typeof M.TranscriptSegmentSchema>;
export type TranscribeResponse = z.infer<typeof M.TranscribeResponseSchema>;
export type ScreenshotMessage = z.infer<typeof M.ScreenshotMessageSchema>;
export type ReadScreenshotResponse = z.infer<typeof M.ReadScreenshotResponseSchema>;

export type FeedbackRequest = z.infer<typeof T.FeedbackRequestSchema>;
export type FeedbackCount = z.infer<typeof T.FeedbackCountSchema>;
export type TrustMetric = z.infer<typeof T.TrustMetricSchema>;
export type TrustRow = z.infer<typeof T.TrustRowSchema>;
export type TrustRun = z.infer<typeof T.TrustRunSchema>;
export type TrustResponse = z.infer<typeof T.TrustResponseSchema>;
