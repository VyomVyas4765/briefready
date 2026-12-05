export { ENGINE_VERSION } from './version';
export { ENGINE } from './config';
export * from './schemas/analysis';
export * from './schemas/brief';
export * from './schemas/api';
export * from './schemas/share';
export type * from './types';

// Data
export { decisionMaps, lexicon, getProjectType, getSlot } from './data';
export type { DecisionMaps, Lexicon, Slot, ProjectType, LoadedWord, InclusionItem } from './data';
export { compileLexicon, type CompiledLexicon } from './lexicon/compiled';

// Text and privacy
export { normalizeForMatch, normalizeQuote, toOriginalSpan } from './text/normalize';
export {
  mask,
  unmask,
  createMasker,
  hasMaskToken,
  type MaskResult,
  type MaskCounts,
} from './privacy/mask';
export {
  parseWhatsApp,
  prepareChatInput,
  ChatParseError,
  type ParsedChat,
  type ParsedMessage,
  type SenderSummary,
} from './chat/parseWhatsApp';

// Analysis stages
export { instantScan } from './scan/instantScan';
export { classifyProjectType, scoreProjectTypes } from './classify/projectType';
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
} from './gap/cluster';
export {
  selectGapPhrases,
  applyAmbiguities,
  lexiconAmbiguityFor,
  type GapPhrase,
} from './gap/phrases';
export { clientScopes, relevantSlots, slotStates } from './derive/context';
export { deriveAll, type AnalysisDraft } from './pipeline/deriveAll';
export {
  rulesPipeline,
  prepareTextInput,
  looksLikeRequest,
  newId,
  type RulesPipelineOptions,
} from './pipeline/rulesPipeline';

// Brief, exports and tools
export {
  composeBrief,
  composeSummary,
  composeImprovedRequest,
  formatBriefDate,
  toMarkdown,
  toPlainText,
  toWhatsApp,
  type ComposeOptions,
  type Profile,
} from './compose';
export {
  checkEdit,
  applyEdit,
  keepAsAssumption,
  type EditCheck,
  type EditProblem,
} from './edit/editGuard';
export { checkReply, type ReplyCheckResult } from './tools/replyCheck';
