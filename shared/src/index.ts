export { ENGINE_VERSION } from './version';
export { ENGINE } from './config';
export * from './schemas/analysis';
export * from './schemas/brief';
export * from './schemas/api';
export * from './schemas/share';
export * from './schemas/media';
export * from './schemas/trust';
export type * from './types';

// Data
export { decisionMaps, lexicon, getProjectType, getSlot } from './data';
export type { DecisionMaps, Lexicon, Slot, ProjectType, LoadedWord, InclusionItem } from './data';
export { compileLexicon, type CompiledLexicon } from './data/lexicon';
export { coaching, coachingFor, type CoachingTip, type FlagType } from './data/coaching';

// Text and privacy
export { normalizeForMatch, normalizeQuote, toOriginalSpan } from './text/normalize';
export { extractNumbers } from './text/numbers';
export {
  mask,
  unmask,
  createMasker,
  hasMaskToken,
  type MaskResult,
  type MaskCounts,
} from './input/mask';
export {
  prepareVoiceInput,
  prepareScreenshotInput,
  mergeScreenshots,
  messageAt,
  formatClock,
  withLocalInput,
} from './input/media';
export {
  addChunk,
  toggleRole,
  prepareCallInput,
  callTopics,
  askNext,
  type CallLine,
  type CallTopic,
  type TopicState,
} from './input/call';
export { resolveRelativeDate, describeRelativeDate, type RelativeDate } from './text/relativeDates';
export {
  parseWhatsApp,
  prepareChatInput,
  ChatParseError,
  type ParsedChat,
  type ParsedMessage,
  type SenderSummary,
} from './input/whatsapp';

// Analysis stages
export { instantScan } from './rules/scan';
export { classifyProjectType, scoreProjectTypes } from './rules/projectType';
export { extractRulePoints } from './rules/extractors';
export {
  locateQuote,
  ground,
  namesIn,
  trimLongQuote,
  type GroundResult,
  type LocatedQuote,
} from './verify/quotes';
export {
  buildAmbiguity,
  clusterIndices,
  cosine,
  entropy,
  lexicalSimilarity,
  lexiconAmbiguity,
  quantitiesDiffer,
} from './gap/cluster';
export {
  selectGapPhrases,
  applyAmbiguities,
  guardAgreement,
  lexiconAmbiguityFor,
  type GapPhrase,
} from './gap/phrases';
export { clientScopes, relevantSlots, slotStates } from './derive/context';
export { deriveAll, type AnalysisDraft } from './derive/deriveAll';
export { emptyAids } from './derive/aids';
export { deliverableLabel, isHedged } from './text/wording';
export {
  rulesPipeline,
  prepareTextInput,
  looksLikeRequest,
  newId,
  type RulesPipelineOptions,
} from './derive/rulesPipeline';

// Brief, exports and tools
export {
  composeBrief,
  composeClientBrief,
  defaultNextStep,
  BRIEF_LOCALES,
  docLabels,
  localize,
  type BriefLocale,
  coreMissing,
  sectionHeading,
  composeSummary,
  composeImprovedRequest,
  formatBriefDate,
  toMarkdown,
  toPlainText,
  toWhatsApp,
  type ComposeOptions,
  type Profile,
} from './brief';
export {
  checkEdit,
  applyEdit,
  keepAsAssumption,
  type EditCheck,
  type EditProblem,
} from './brief/editGuard';
export { checkReply, type ReplyCheckResult } from './brief/replyCheck';
export {
  snapshotScope,
  scopeDiff,
  changeRequestReply,
  acceptChanges,
  type ScopeItem,
  type ScopeVersion,
  type ScopeDiff,
  type DiffItem,
} from './brief/scopeDiff';
export {
  applyReplies,
  undoChange,
  toReplies,
  replyId,
  replyQuote,
  isUndecided,
  type AppliedReplies,
} from './brief/replies';

// AI output (server side): schemas and verification
export * from './schemas/llm';
export {
  verifyExtraction,
  mergeProjectTypes,
  applySafetyNet,
  type VerifiedExtraction,
} from './verify/extraction';
export { blockedSpans } from './rules/extractors';
export { inclusionCatalogue } from './rules/inclusions';
