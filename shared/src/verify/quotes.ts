/**
 * Code, not the AI, decides whether a quote is really in the client's text (`locateQuote`) and whether a
 * statement says only what its quote says (`ground`).
 */
import { lexicon as defaultLexicon, type Lexicon } from '../data';
import { compileLexicon } from '../lexicon/compiled';
import { normalizeForMatch, normalizeQuote, toOriginalSpan } from '../text/normalize';
import { extractNumbers } from '../text/numbers';
import { contentWords, overlaps, trimSpan } from '../text/terms';
import { ENGINE } from '../config';
import type { Quote, Span } from '../types';

export interface LocatedQuote {
  text: string;
  span: Span;
  match: Quote['match'];
}

export interface LocateOptions {
  /** Only accept quotes inside these spans (e.g. the client's chat messages). */
  allowedRanges?: readonly Span[];
  /** Spans already used by another point of the same slot; a different occurrence is preferred. */
  used?: readonly Span[];
}

const normCache = new Map<string, ReturnType<typeof normalizeForMatch>>();

function normalizedSource(source: string) {
  let entry = normCache.get(source);
  if (!entry) {
    entry = normalizeForMatch(source);
    if (normCache.size > 20) normCache.clear();
    normCache.set(source, entry);
  }
  return entry;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1]! + 1, previous[j]! + 1, previous[j - 1]! + cost);
    }
    previous = current;
  }
  return previous[b.length]!;
}

function within(span: Span, ranges: readonly Span[] | undefined): boolean {
  return !ranges || ranges.some((range) => range.start <= span.start && span.end <= range.end);
}

/**
 * 1. Every exact occurrence of the normalised quote; prefers one not already used for the same slot.
 * 2. Otherwise, for quotes of 3+ words, the best fuzzy window (similarity ≥ 0.90); the quote's text is then
 *    replaced by the real source text.
 * 3. Otherwise null: the point is dropped.
 */
export function locateQuote(
  source: string,
  quote: string,
  options: LocateOptions = {},
): LocatedQuote | null {
  const { norm, map } = normalizedSource(source);
  const target = normalizeQuote(quote);
  if (!target) return null;

  const occurrences: Span[] = [];
  for (let at = norm.indexOf(target); at !== -1; at = norm.indexOf(target, at + 1)) {
    const span = toOriginalSpan(at, at + target.length, map);
    if (within(span, options.allowedRanges)) occurrences.push(span);
  }
  if (occurrences.length) {
    const span =
      occurrences.find((candidate) => !options.used?.some((used) => overlaps(used, candidate))) ??
      occurrences[0]!;
    const text = source.slice(span.start, span.end);
    return { text, span, match: text === quote.trim() ? 'exact' : 'normalized' };
  }

  // Fuzzy matching compares words without punctuation, so quotes and full stops don't count as edits.
  const bare = (word: string) => word.replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
  const quoteTokens = target.split(' ').map(bare).filter(Boolean);
  if (quoteTokens.length < 3) return null;
  const bareTarget = quoteTokens.join(' ');

  // Token positions in the normalised source.
  const tokens: { start: number; end: number; text: string }[] = [];
  for (const m of norm.matchAll(/\S+/g)) {
    const text = bare(m[0]);
    if (text) tokens.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, text });
  }
  const quoteSet = new Set(quoteTokens);
  let best: { score: number; start: number; end: number } | undefined;
  for (let size = Math.max(1, quoteTokens.length - 2); size <= quoteTokens.length + 2; size++) {
    for (let i = 0; i + size <= tokens.length; i++) {
      const window = tokens.slice(i, i + size);
      // Cheap pre-filter: at least half the quote's words must be present before paying for Levenshtein.
      const shared = window.filter((token) => quoteSet.has(token.text)).length;
      if (shared < quoteTokens.length / 2) continue;
      const candidate = window.map((token) => token.text).join(' ');
      const score =
        1 - levenshtein(candidate, bareTarget) / Math.max(candidate.length, bareTarget.length);
      if (score >= ENGINE.FUZZY_MIN && (!best || score > best.score)) {
        const start = window[0]!.start;
        const end = window[window.length - 1]!.end;
        if (within(toOriginalSpan(start, end, map), options.allowedRanges))
          best = { score, start, end };
      }
    }
  }
  if (!best) return null;
  const span = trimSpan(source, toOriginalSpan(best.start, best.end, map));
  return { text: source.slice(span.start, span.end), span, match: 'fuzzy' };
}

export interface GroundResult {
  numbers: 'ok' | 'fail';
  names: 'ok' | 'fail';
  /** Share of the statement's content words found in the quotes (0–1). */
  overlap: number;
  sharedWords: number;
  /** Numbers in the statement that the quotes don't contain. */
  missingNumbers: number[];
  /** Names or specifics in the statement that the quotes don't contain. */
  missingNames: string[];
  result: 'verified' | 'quote-as-statement' | 'weak';
}

const MASK_TOKEN = /\[(?:EMAIL|PHONE|UPI|NAME)_\d+\]/g;

/** Capitalised (not sentence-initial), mixed-case, platform and brand tokens, plus mask tokens. */
export function namesIn(statement: string, lexicon: Lexicon = defaultLexicon): string[] {
  const lex = compileLexicon(lexicon);
  const names = new Set<string>(statement.match(MASK_TOKEN) ?? []);
  const withoutTokens = statement.replace(MASK_TOKEN, ' ');
  for (const m of withoutTokens.matchAll(/[\p{L}][\p{L}\p{M}\p{N}.&'’-]*/gu)) {
    const word = m[0].replace(/[.'’-]+$/u, '').replace(/['’]s$/u, '');
    if (word.length < 2) continue;
    const before = withoutTokens.slice(0, m.index ?? 0);
    const afterAbbreviation = /(?:^|\s)(?:dr|mr|mrs|ms|st|prof)\.\s*$/iu.test(before);
    const sentenceInitial = /(^|[.!?]\s+)\s*$/u.test(before) && !afterAbbreviation;
    const lower = word.toLowerCase();
    const capitalised = /^\p{Lu}/u.test(word) && !sentenceInitial;
    const mixedCase = /^\p{Ll}+\p{Lu}/u.test(word) || /\p{Ll}\p{Lu}/u.test(word.slice(1));
    if (capitalised || mixedCase || lex.platformByLower.has(lower) || lex.brandByLower.has(lower)) {
      names.add(word);
    }
  }
  return [...names];
}

/**
 * Checks a statement against its quote(s): every number and every name or specific must appear in the
 * quotes (hard checks), and enough content words must be shared (soft check).
 */
export function ground(
  statement: string,
  quotes: readonly string[],
  lexicon: Lexicon = defaultLexicon,
): GroundResult {
  const lex = compileLexicon(lexicon);
  const quoteText = quotes.join(' \n ');
  const quoteNumbers = new Set(extractNumbers(quoteText, lexicon));
  const missingNumbers = [...new Set(extractNumbers(statement, lexicon))].filter(
    (value) => !quoteNumbers.has(value),
  );
  const quoteLower = quoteText.toLowerCase();
  const missingNames = namesIn(statement, lexicon).filter(
    (name) => !quoteLower.includes(name.toLowerCase()),
  );

  // Words without digits, plus each number's value, so "₹15,000" and "15k" count as the same word.
  const overlapWords = (text: string, values: Iterable<number>) =>
    new Set([
      ...contentWords(text, lex.stopwords).filter((word) => !/\d/.test(word)),
      ...[...values].map((value) => `#${value}`),
    ]);
  const statementWords = overlapWords(statement, extractNumbers(statement, lexicon));
  const quoteWords = overlapWords(quoteText, quoteNumbers);
  const shared = [...statementWords].filter((word) => quoteWords.has(word)).length;
  const overlap = statementWords.size ? shared / statementWords.size : 1;
  const softOk =
    statementWords.size === 0 ||
    overlap >= ENGINE.OVERLAP_MIN ||
    shared >= 2 ||
    (shared >= 1 && statementWords.size <= 4);

  const numbers = missingNumbers.length ? 'fail' : 'ok';
  const names = missingNames.length ? 'fail' : 'ok';
  const result =
    numbers === 'fail' || names === 'fail' ? 'quote-as-statement' : softOk ? 'verified' : 'weak';
  return { numbers, names, overlap, sharedWords: shared, missingNumbers, missingNames, result };
}

/** Quotes longer than 40 words are cut down to the clause that best matches the statement. */
export function trimLongQuote(
  quote: LocatedQuote,
  statement: string,
  lexicon: Lexicon = defaultLexicon,
): LocatedQuote {
  const wordCount = quote.text.trim().split(/\s+/).length;
  if (wordCount <= 40) return quote;
  const lex = compileLexicon(lexicon);
  const statementWords = new Set(contentWords(statement, lex.stopwords));
  let best: { score: number; start: number; end: number } | undefined;
  for (const m of quote.text.matchAll(/[^,.;!?\n]+/g)) {
    const words = contentWords(m[0], lex.stopwords);
    const score = words.filter((word) => statementWords.has(word)).length;
    const start = (m.index ?? 0) + (m[0].length - m[0].trimStart().length);
    const end = (m.index ?? 0) + m[0].trimEnd().length;
    if (end > start && (!best || score > best.score)) best = { score, start, end };
  }
  if (!best) return quote;
  return {
    text: quote.text.slice(best.start, best.end),
    span: { start: quote.span.start + best.start, end: quote.span.start + best.end },
    match: quote.match,
  };
}
