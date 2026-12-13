/**
 * Chooses which vague phrases the Gap Simulator examines (at most 6), and applies a phrase's ambiguity to
 * the points: agreed phrases confirm their points, disputed ones make them Unclear.
 */
import { ENGINE } from '../config';
import { decisionMaps as defaultMaps, type DecisionMaps } from '../data';
import type { CompiledLexicon } from '../data/lexicon';
import { kindForSlot, makeQuote, makeRulePoint } from '../rules/points';
import { urgencyStatement, vagueStatement } from '../rules/extractors';
import { findLikeRefs } from '../rules/likeRefs';
import { enclosing, sentences } from '../text/clauses';
import { findAll, overlaps } from '../text/terms';
import type { VagueCategory } from '../schemas/llm';
import type { Ambiguity, Highlight, Point, SourceMessage, Span } from '../types';
import { lexiconAmbiguity } from './cluster';

export interface GapPhrase {
  /** "p1" … "p6". */
  id: string;
  phrase: string;
  span: Span;
  /** The sentence it appears in (given to the AI readers as context). */
  context: string;
  slotId: string;
  /** Lexicon loaded word id, when the phrase came from the lexicon. */
  termId?: string;
  likeReference?: string;
  /** The AI's kind of vagueness, for phrases the AI found. */
  category?: VagueCategory;
}

interface Candidate extends Omit<GapPhrase, 'id'> {
  score: number;
}

/**
 * Candidates: lexicon loaded words and like-references in the client's words (plus extra AI phrases in full
 * mode). Overlaps keep the longer phrase. Score = slot weight + 1 if in the lexicon + 1 if a like-reference.
 */
export function selectGapPhrases(args: {
  text: string;
  scopes: readonly Span[];
  highlights: readonly Highlight[];
  blocked: readonly Span[];
  lex: CompiledLexicon;
  extra?: readonly { phrase: string; span: Span; slotId?: string; category?: VagueCategory }[];
  maps?: DecisionMaps;
}): GapPhrase[] {
  const { text, scopes, lex } = args;
  const maps = args.maps ?? defaultMaps;
  const weight = (slotId: string) => maps.slots[slotId]?.weight ?? 2;
  const inScope = (span: Span) =>
    scopes.some((scope) => scope.start <= span.start && span.end <= scope.end) &&
    !args.blocked.some((blocked) => overlaps(blocked, span));
  const allSentences = scopes.flatMap((scope) => sentences(text, scope));
  const contextOf = (span: Span) => {
    const sentence = enclosing(allSentences, span);
    return text.slice(sentence.start, sentence.end);
  };

  const candidates: Candidate[] = [];
  for (const highlight of args.highlights) {
    if ((highlight.kind !== 'loaded' && highlight.kind !== 'urgency') || !highlight.termId)
      continue;
    if (!inScope(highlight.span)) continue;
    const word = lex.loadedById.get(highlight.termId);
    if (!word) continue;
    const slotId = word.slotHint ?? 'other';
    candidates.push({
      phrase: text.slice(highlight.span.start, highlight.span.end),
      span: highlight.span,
      context: contextOf(highlight.span),
      slotId,
      termId: word.id,
      score: weight(slotId) + 1,
    });
  }
  for (const scope of scopes) {
    for (const ref of findLikeRefs(text, lex, scope)) {
      if (!inScope(ref.span)) continue;
      candidates.push({
        phrase: text.slice(ref.span.start, ref.span.end),
        span: ref.span,
        context: contextOf(ref.span),
        slotId: 'reference_sites',
        likeReference: ref.reference,
        score: weight('reference_sites') + 1,
      });
    }
  }
  for (const extra of args.extra ?? []) {
    if (!inScope(extra.span)) continue;
    const slotId = extra.slotId ?? 'other';
    candidates.push({ ...extra, slotId, context: contextOf(extra.span), score: weight(slotId) });
  }

  // Overlapping candidates: keep the longer phrase.
  const byLength = [...candidates].sort(
    (a, b) =>
      b.span.end - b.span.start - (a.span.end - a.span.start) || a.span.start - b.span.start,
  );
  const kept: Candidate[] = [];
  for (const candidate of byLength) {
    const longer = kept.find((other) => overlaps(other.span, candidate.span));
    if (!longer) {
      kept.push(candidate);
      continue;
    }
    // "more followers and engagement" keeps what "more followers" knows (lexicon word, like-reference).
    if (candidate.termId && !longer.termId) {
      longer.termId = candidate.termId;
      longer.score = Math.max(longer.score, candidate.score);
    }
    if (candidate.likeReference && !longer.likeReference)
      longer.likeReference = candidate.likeReference;
    if (candidate.category && !longer.category) longer.category = candidate.category;
  }
  return kept
    .sort((a, b) => b.score - a.score || a.span.start - b.span.start)
    .slice(0, ENGINE.GAP_MAX_PHRASES)
    .sort((a, b) => a.span.start - b.span.start)
    .map(({ score: _score, ...phrase }, index) => ({ id: `p${index + 1}`, ...phrase }));
}

/** Rules mode: each phrase gets the lexicon's common readings (or the "like X" aspects). */
export function lexiconAmbiguityFor(phrase: GapPhrase, lex: CompiledLexicon): Ambiguity {
  if (phrase.likeReference)
    return lexiconAmbiguity(phrase.phrase, lex.lexicon.likeAspects.slice(0, 4));
  const word = phrase.termId ? lex.loadedById.get(phrase.termId) : undefined;
  return lexiconAmbiguity(phrase.phrase, word?.commonReadings ?? []);
}

/** A deadline or budget phrase with no actual date or amount in it ("before Diwali", "not too expensive"). */
function lacksValue(phrase: GapPhrase, lex: CompiledLexicon): boolean {
  const has = (regex: RegExp) => findAll(regex, phrase.phrase).length > 0;
  if (phrase.slotId === 'deadline' || phrase.slotId === 'start_date') {
    return (
      !has(lex.patterns.dateExplicit) &&
      !has(lex.patterns.relativeDate) &&
      !has(lex.patterns.duration)
    );
  }
  if (phrase.slotId === 'budget') return !has(lex.patterns.money);
  return false;
}

const TASTE_OR_TONE = new Set<VagueCategory>(['taste', 'tone']);

/**
 * AI readers agreeing is not the client confirming. Agreement may settle a phrase the AI flagged, but not:
 * - deadline or budget wording with no date or amount ("quickly", "before Diwali", "not too expensive"):
 *   the date or amount is still missing, whatever the readers assume;
 * - a word from the lexicon's loaded-word list ("modern", "simple", "premium"): people are known to mean
 *   different things by these, and models tend to share one default reading;
 * - a phrase the AI found about taste or tone ("aesthetic", "classy vibe", "punchy"), for the same reason,
 *   whether or not the lexicon knows it.
 * For those, the readers' consensus is kept and the other common readings are added (without counts), so the
 * phrase stays Unclear and its question offers every reading.
 */
export function guardAgreement(
  phrase: GapPhrase,
  ambiguity: Ambiguity,
  lex: CompiledLexicon,
): Ambiguity {
  if (ambiguity.severity !== 'none') return ambiguity;
  if (lacksValue(phrase, lex)) return { ...ambiguity, severity: 'medium' };
  const word = phrase.termId ? lex.loadedById.get(phrase.termId) : undefined;
  // Which part of "like Zomato" is meant is open by nature; the aspects are the other readings.
  const alternatives = phrase.likeReference ? lex.lexicon.likeAspects : word?.commonReadings;
  if (!alternatives) {
    return TASTE_OR_TONE.has(phrase.category ?? 'other')
      ? { ...ambiguity, severity: 'medium' }
      : ambiguity;
  }
  const seen = new Set(ambiguity.readings.map((reading) => reading.text.toLowerCase()));
  const extra = alternatives
    .filter((reading) => !seen.has(reading.toLowerCase()))
    .slice(0, Math.max(0, 4 - ambiguity.readings.length))
    .map((text) => ({ text, count: 0 }));
  const readings = [...ambiguity.readings, ...extra];
  return { ...ambiguity, readings, clusters: readings.length, severity: 'medium' };
}

/**
 * Applies the Gap Simulator's result for each phrase:
 * - readers agree (severity none): vague points on the phrase become Confirmed; the phrase is "agreed".
 * - readers disagree: those points carry the ambiguity and become Unclear; if no point covers the phrase,
 *   an Unclear point is created for it.
 */
export function applyAmbiguities(args: {
  text: string;
  points: Point[];
  results: readonly { phrase: GapPhrase; ambiguity: Ambiguity }[];
  lex: CompiledLexicon;
  messages?: readonly SourceMessage[];
  maps?: DecisionMaps;
}): { points: Point[]; agreedPhrases: { phrase: string; reading: string }[] } {
  const points = args.points.map((point) => ({ ...point }));
  const agreedPhrases: { phrase: string; reading: string }[] = [];
  for (const { phrase, ambiguity: measured } of args.results) {
    const ambiguity = guardAgreement(phrase, measured, args.lex);
    // A point is "about" this phrase if it is vague, overlaps it, and either shares its slot or is mostly
    // the phrase itself (so "best" never attaches to a deadline clause that merely contains it).
    const covering = points.filter(
      (point) =>
        point.vague &&
        point.quotes.some((quote) => {
          if (!overlaps(quote.span, phrase.span)) return false;
          if (point.slotId === phrase.slotId) return true;
          const shared =
            Math.min(quote.span.end, phrase.span.end) -
            Math.max(quote.span.start, phrase.span.start);
          return shared >= 0.5 * (quote.span.end - quote.span.start);
        }),
    );
    if (ambiguity.severity === 'none') {
      for (const point of covering) {
        if (!point.flags.includes('contradiction')) point.status = 'confirmed';
        point.ambiguity = ambiguity;
      }
      const reading = ambiguity.readings[0]?.text;
      if (reading) agreedPhrases.push({ phrase: phrase.phrase, reading });
      continue;
    }
    if (covering.length) {
      for (const point of covering) {
        point.status = 'unclear';
        point.ambiguity = ambiguity;
      }
      continue;
    }
    const word = phrase.termId ? args.lex.loadedById.get(phrase.termId) : undefined;
    const statement = phrase.likeReference
      ? `Wants it like ${phrase.likeReference} (which part isn't said)`
      : phrase.slotId === 'deadline'
        ? urgencyStatement(phrase.phrase)
        : vagueStatement(phrase.phrase, word?.statementTemplate);
    const point = makeRulePoint(
      {
        kind: kindForSlot(phrase.slotId),
        slotId: phrase.slotId,
        status: 'unclear',
        statement,
        quote: makeQuote(args.text, phrase.span, args.messages),
      },
      args.maps,
    );
    point.ambiguity = ambiguity;
    points.push(point);
  }
  return { points, agreedPhrases };
}
