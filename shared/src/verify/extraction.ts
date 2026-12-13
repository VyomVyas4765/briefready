/**
 * The AI proposes; code decides. Turns the extraction model's output into points only after every quote has
 * been found in the client's own words (exact, or a close match replaced by the real text), every number and
 * name in a statement has been checked against its quote, and nothing comes from an instruction aimed at the AI.
 */
import {
  decisionMaps as defaultMaps,
  lexicon as defaultLexicon,
  type DecisionMaps,
  type Lexicon,
} from '../data';
import { clientScopes } from '../derive/context';
import { compileLexicon, isPlatformMention } from '../data/lexicon';
import { blockedSpans } from '../rules/extractors';
import { findLikeRefs } from '../rules/likeRefs';
import { messageAt, slotDefaults } from '../rules/points';
import type { ExtractionOutput, VagueCategory } from '../schemas/llm';
import { findAll, overlaps } from '../text/terms';
import type {
  AnalysisInput,
  Contradiction,
  InclusionState,
  Point,
  ProjectTypeGuess,
  ProjectTypeId,
  Quote,
  Span,
} from '../types';
import { ground, locateQuote, trimLongQuote } from './quotes';

export interface VerifiedExtraction {
  points: Point[];
  contradictions: Contradiction[];
  inclusions: InclusionState[];
  /** Vague phrases and "like X" references the AI found, located in the text (Gap Simulator candidates). */
  extraPhrases: { phrase: string; span: Span; slotId?: string; category?: VagueCategory }[];
  projectTypes: ProjectTypeGuess[];
  isProjectRequest: boolean;
  injectionDetected: boolean;
  /** Quotes that couldn't be found in the client's text: those points were dropped. */
  droppedQuotes: number;
  /** Statements replaced by the client's own words because a number or name wasn't in the quote. */
  groundingFixes: number;
}

const ONLY_TOKENS_OR_PUNCTUATION =
  /^[\s\p{P}\p{S}]*(?:\[(?:EMAIL|PHONE|UPI|NAME)_\d+\][\s\p{P}\p{S}]*)*$/u;

/** A deadline quote with no date, duration or relative date; a budget quote with no amount. */
function missingValue(
  slotId: string,
  quote: string,
  lex: ReturnType<typeof compileLexicon>,
): boolean {
  const has = (regex: RegExp) => findAll(regex, quote).length > 0;
  if (slotId === 'deadline' || slotId === 'start_date') {
    return (
      !has(lex.patterns.dateExplicit) &&
      !has(lex.patterns.relativeDate) &&
      !has(lex.patterns.duration)
    );
  }
  if (slotId === 'budget') return !has(lex.patterns.money) && !has(lex.patterns.moneyRange);
  return false;
}

function iou(a: Span, b: Span): number {
  const shared = Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
  const union = Math.max(a.end, b.end) - Math.min(a.start, b.start);
  return union ? shared / union : 0;
}

const PLATFORM_SLOTS = new Set(['platform', 'store_platform', 'app_platforms']);

export function verifyExtraction(
  output: ExtractionOutput,
  input: AnalysisInput,
  options: { lexicon?: Lexicon; maps?: DecisionMaps } = {},
): VerifiedExtraction {
  const lexicon = options.lexicon ?? defaultLexicon;
  const maps = options.maps ?? defaultMaps;
  const lex = compileLexicon(lexicon);
  const text = input.masked;
  const scopes = clientScopes(input);
  const blocked = blockedSpans(text, scopes, lex);
  // Names said inside a "like X": "like a Shopify store" doesn't settle the platform.
  const likeNames = scopes.flatMap((scope) =>
    findLikeRefs(text, lex, scope).map((ref) => ref.refSpan),
  );
  const isChat = input.kind === 'chat';
  const messages = input.messages;

  /** Where a quote may come from: the client's messages (one message if the AI named it), or the whole text. */
  const allowedFor = (messageId: string | undefined): Span[] | undefined => {
    if (!isChat) return undefined;
    const named = messageId
      ? messages?.find((m) => m.id === messageId && m.role === 'client')
      : undefined;
    return named?.span ? [named.span] : scopes;
  };
  const locate = (quote: string, messageId?: string, used?: Span[]) => {
    const allowed = allowedFor(messageId);
    // If the AI named the wrong message, fall back to any client message.
    const found =
      locateQuote(text, quote, {
        ...(allowed ? { allowedRanges: allowed } : {}),
        ...(used ? { used } : {}),
      }) ??
      (isChat && messageId
        ? locateQuote(text, quote, { allowedRanges: scopes, ...(used ? { used } : {}) })
        : null);
    if (!found || blocked.some((b) => overlaps(b, found.span))) return null;
    return found;
  };
  const toQuote = (found: { text: string; span: Span; match: Quote['match'] }): Quote => {
    const quote: Quote = { text: found.text, span: found.span, match: found.match };
    const message = messageAt(messages, found.span);
    if (message) quote.messageId = message.id;
    return quote;
  };

  let droppedQuotes = 0;
  let groundingFixes = 0;
  const used = new Map<string, Span[]>();
  const points: Point[] = [];

  for (const proposed of output.points) {
    const slotId = maps.slots[proposed.slotId] ? proposed.slotId : 'other';
    let found = locate(proposed.quote, proposed.messageId, used.get(slotId));
    if (!found) {
      droppedQuotes++;
      continue;
    }
    found = trimLongQuote(found, proposed.statement, lexicon);
    if (ONLY_TOKENS_OR_PUNCTUATION.test(found.text)) continue; // contact details are never requirements
    // "Hamari dukaan" is a shop, not the store builder Dukaan: a platform must be named as one.
    if (proposed.kind === 'platform' || PLATFORM_SLOTS.has(slotId)) {
      const named = findAll(lex.platforms, found.text);
      if (named.length && !named.some((match) => isPlatformMention(match.text))) continue;
    }

    const check = ground(proposed.statement, [found.text], lexicon);
    let statement = proposed.statement;
    let grounding: Point['grounding'] = 'verified';
    const flags: string[] = [];
    let originalStatement: string | undefined;
    if (check.result === 'quote-as-statement') {
      originalStatement = statement;
      statement = found.text;
      grounding = 'quote-as-statement';
      groundingFixes++;
    } else if (check.result === 'weak') {
      flags.push('weak_support');
    }

    const quote = toQuote(found);
    // A client's "yes" may point at the freelancer's suggestion it agrees to.
    if (proposed.contextMessageId && quote.messageId) {
      const context = messages?.find(
        (m) => m.id === proposed.contextMessageId && m.role !== 'client',
      );
      if (context) quote.contextMessageId = context.id;
    }

    const { whoDecides, impact } = slotDefaults(slotId, maps);
    const point: Point = {
      id: `ai-${slotId}-${proposed.kind}-${found.span.start}-${found.span.end}`,
      statement,
      status: proposed.vague ? 'unclear' : 'confirmed',
      kind: proposed.kind,
      slotId,
      quotes: [quote],
      origin: 'ai',
      grounding,
      whoDecides,
      impact,
      flags,
    };
    if (proposed.vague) point.vague = true;
    // "Before Diwali" or "not too expensive" can't be a confirmed deadline or budget: the value is missing.
    if (point.status === 'confirmed' && missingValue(slotId, found.text, lex)) {
      point.status = 'unclear';
      point.vague = true;
      point.flags.push(slotId === 'budget' ? 'no_amount' : 'no_date');
    }
    // Built on it, or only like it? A platform named in a like-reference stays open.
    if (
      point.status === 'confirmed' &&
      (point.kind === 'platform' || PLATFORM_SLOTS.has(slotId)) &&
      likeNames.some((span) => overlaps(span, found!.span))
    ) {
      point.status = 'unclear';
      point.vague = true;
      point.flags.push('like_reference');
    }
    if (originalStatement) point.originalStatement = originalStatement;

    // Merge with a point of the same slot quoting (almost) the same words.
    const twin = points.find(
      (other) =>
        other.slotId === slotId && other.quotes.some((q) => iou(q.span, found!.span) >= 0.6),
    );
    if (twin) {
      if (
        !twin.quotes.some((q) => q.span.start === quote.span.start && q.span.end === quote.span.end)
      ) {
        twin.quotes.push(quote);
      }
      if (twin.grounding !== 'verified' && grounding === 'verified') {
        twin.statement = statement;
        twin.grounding = grounding;
      }
      continue;
    }
    used.set(slotId, [...(used.get(slotId) ?? []), found.span]);
    points.push(point);
  }

  const contradictions: Contradiction[] = [];
  output.contradictions.forEach((proposed, index) => {
    const a = locate(proposed.quoteA);
    const b = locate(proposed.quoteB);
    if (!a || !b || overlaps(a.span, b.span)) return;
    const [first, later] = a.span.start <= b.span.start ? [a, b] : [b, a];
    const contradiction: Contradiction = {
      id: `c-ai-${index + 1}`,
      a: toQuote(first),
      b: toQuote(later),
      note: proposed.note,
      source: 'ai',
    };
    if (proposed.slotId && maps.slots[proposed.slotId]) contradiction.slotId = proposed.slotId;
    else {
      // No slot given: use the slot of the points the two quotes belong to, if they agree.
      const slotAt = (span: Span) =>
        points.find((p) => p.quotes.some((q) => overlaps(q.span, span)))?.slotId;
      const slotA = slotAt(first.span);
      if (slotA && slotA !== 'other' && slotA === slotAt(later.span)) contradiction.slotId = slotA;
    }
    contradictions.push(contradiction);
  });

  const inclusions: InclusionState[] = [];
  for (const proposed of output.inclusions) {
    const item = lexicon.inclusions.find((candidate) => candidate.id === proposed.itemId);
    const found = item ? locate(proposed.quote) : null;
    if (!item || !found || inclusions.some((state) => state.itemId === item.id)) continue;
    inclusions.push({
      itemId: item.id,
      label: item.label,
      state: proposed.stance,
      quote: toQuote(found),
    });
  }

  const extraPhrases: VerifiedExtraction['extraPhrases'] = [];
  for (const like of output.likeReferences) {
    const found = locate(like.quote, like.messageId);
    if (found)
      extraPhrases.push({
        phrase: found.text,
        span: found.span,
        slotId: 'reference_sites',
        category: 'reference',
      });
  }
  for (const vague of output.vaguePhrases) {
    const found = locate(vague.phrase, vague.messageId);
    if (!found) continue;
    const covering = points.find((point) => point.quotes.some((q) => overlaps(q.span, found.span)));
    const slotId =
      covering?.slotId ?? lex.loadedByTerm.get(found.text.toLowerCase())?.slotHint ?? undefined;
    extraPhrases.push(
      slotId
        ? { phrase: found.text, span: found.span, slotId, category: vague.category }
        : { phrase: found.text, span: found.span, category: vague.category },
    );
  }

  const projectTypes: ProjectTypeGuess[] = output.projectTypes
    .map((type) => ({ id: type.type, confidence: type.confidence, source: 'ai' as const }))
    .sort((a, b) => b.confidence - a.confidence);

  return {
    points,
    contradictions,
    inclusions,
    extraPhrases,
    projectTypes,
    isProjectRequest: output.isProjectRequest,
    injectionDetected: output.injectionDetected,
    droppedQuotes,
    groundingFixes,
  };
}

/**
 * Primary type: the AI's if it is at least 60% sure, otherwise the rules' guess; secondary types are the union
 * of both (the AI's need 50% confidence). A type the user chose always wins.
 */
export function mergeProjectTypes(
  rules: readonly ProjectTypeGuess[],
  ai: readonly ProjectTypeGuess[],
  typeHint?: ProjectTypeId,
): ProjectTypeGuess[] {
  if (typeHint) return [{ id: typeHint, confidence: 1, source: 'user' }];
  const aiPrimary = ai[0];
  const primary = aiPrimary && aiPrimary.confidence >= 0.6 ? aiPrimary : (rules[0] ?? aiPrimary);
  if (!primary) return [{ id: 'other', confidence: 0.3, source: 'rules' }];
  const result: ProjectTypeGuess[] = [primary];
  const secondaries = [...rules.slice(1), ...ai.slice(1).filter((type) => type.confidence >= 0.5)];
  for (const candidate of secondaries) {
    if (candidate.id !== 'other' && !result.some((existing) => existing.id === candidate.id)) {
      result.push(candidate);
    }
  }
  return result;
}

/**
 * The rules extractors as a safety net under the AI. Their high-precision points (exact by construction) are
 * added for decisions the AI didn't confirm, e.g. an explicit budget, date, page count or "photos we will send".
 * When the AI only offered a vaguer, wider version of the same thing (all of "Build a modern website quickly"
 * marked vague), the precise rules point replaces it; the vague words are still read by the Gap Simulator.
 */
export function applySafetyNet(
  rulesPoints: readonly Point[],
  aiPoints: readonly Point[],
  /** Slots where the rules found two different values: those value points must stay visible. */
  contradictedSlots: ReadonlySet<string> = new Set(),
): Point[] {
  const precise = new Set([
    'deliverable',
    'budget',
    'deadline',
    'page',
    'platform',
    'inclusion',
    'exclusion',
    'constraint',
  ]);
  const confirmedSlots = new Set(
    aiPoints.filter((p) => p.status === 'confirmed').map((p) => p.slotId),
  );
  const additions = rulesPoints.filter(
    (point) =>
      (precise.has(point.kind) || point.slotId === 'sign_off') &&
      ((point.status === 'confirmed' && !confirmedSlots.has(point.slotId)) ||
        // "Budget is 20k, but ideally under 15k": keep both values, even if the AI merged them into one point.
        (contradictedSlots.has(point.slotId) && point.flags.includes('contradiction'))),
  );
  const replaced = new Set<string>();
  const kept = aiPoints.map((point) => ({ ...point }));
  const toAdd: Point[] = [];
  for (const addition of additions) {
    // The AI already has this exact thing (same words), maybe filed under "other": keep the AI's wording,
    // give it the precise slot, and don't add a duplicate.
    const twin = kept.find(
      (point) =>
        point.status === 'confirmed' &&
        point.quotes.some((q) => addition.quotes.some((r) => iou(q.span, r.span) >= 0.6)),
    );
    if (twin) {
      if (twin.slotId === 'other') {
        twin.slotId = addition.slotId;
        twin.whoDecides = addition.whoDecides;
        twin.impact = addition.impact;
      }
      continue;
    }
    toAdd.push(addition);
  }
  for (const addition of toAdd) {
    const quote = addition.quotes[0]?.span;
    if (!quote) continue;
    for (const point of kept) {
      const wide = point.quotes[0]?.span;
      const merged =
        contradictedSlots.has(addition.slotId) && addition.flags.includes('contradiction');
      if (
        (point.status === 'unclear' || merged) &&
        point.slotId === addition.slotId &&
        wide &&
        wide.start <= quote.start &&
        quote.end <= wide.end
      ) {
        replaced.add(point.id);
      }
    }
  }
  return [...kept.filter((point) => !replaced.has(point.id)), ...toAdd];
}
