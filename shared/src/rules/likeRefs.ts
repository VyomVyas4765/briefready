/**
 * Finds "like X" references ("like Zomato", "similar to Practo's", "Haldiram jaisa") and works out which
 * words are the actual reference.
 */
import { isPlatformMention, type CompiledLexicon } from '../data/lexicon';
import type { Span } from '../types';
import { trimSpan } from '../text/terms';

export interface LikeRefMatch {
  reference: string;
  /** The whole phrase, marker included ("Zomato jaisa"). */
  span: Span;
  /** Just the reference ("Zomato"). */
  refSpan: Span;
}

interface Word extends Span {
  text: string;
}

/** Words that can sit between the marker and the reference: "like a Shopify store", "ek Zomato jaisa". */
const ARTICLES = new Set(['a', 'an', 'the', 'ek']);

/** The brand or platform the lexicon knows by these words, as written ("shopify" → "Shopify"). */
function knownName(lex: CompiledLexicon, written: string): string | undefined {
  const lower = written.replace(/\s+/g, ' ').toLowerCase();
  return (
    lex.brandByLower.get(lower) ??
    (isPlatformMention(written) ? lex.platformByLower.get(lower) : undefined)
  );
}

function wordsIn(text: string, span: Span): Word[] {
  const result: Word[] = [];
  const slice = text.slice(span.start, span.end);
  for (const m of slice.matchAll(/\S+/g)) {
    const start = span.start + (m.index ?? 0);
    let end = start + m[0].length;
    // Strip a trailing possessive and punctuation: "Practo's" → "Practo", "Zomato." → "Zomato".
    const possessive = /['’]s$/u.exec(text.slice(start, end));
    if (possessive) end -= possessive[0].length;
    const trimmed = trimSpan(text, { start, end });
    if (trimmed.end > trimmed.start) {
      result.push({ ...trimmed, text: text.slice(trimmed.start, trimmed.end) });
    }
  }
  return result;
}

function pickReference(
  text: string,
  words: Word[],
  nearestIndex: number,
  lex: CompiledLexicon,
): Word | undefined {
  // 1. The longest run of consecutive words that is a known brand or platform, wherever it sits.
  let best: Word | undefined;
  for (let i = 0; i < words.length; i++) {
    for (let j = words.length - 1; j >= i; j--) {
      const first = words[i]!;
      const last = words[j]!;
      const candidate = {
        start: first.start,
        end: last.end,
        text: text.slice(first.start, last.end),
      };
      if (
        knownName(lex, candidate.text) !== undefined &&
        (!best || candidate.text.length > best.text.length)
      ) {
        best = candidate;
      }
    }
  }
  if (best) return best;
  // 2. Otherwise the word next to the marker, if it is capitalised in the original text.
  const nearest = words[nearestIndex];
  if (nearest && /^\p{Lu}/u.test(nearest.text)) return nearest;
  return undefined;
}

export function findLikeRefs(text: string, lex: CompiledLexicon, scope?: Span): LikeRefMatch[] {
  const area = scope ?? { start: 0, end: text.length };
  const slice = text.slice(area.start, area.end);
  const results: LikeRefMatch[] = [];

  const consider = (match: RegExpMatchArray, side: 'before' | 'after') => {
    const capture = match[1];
    if (!capture || match.index === undefined) return;
    const matchStart = area.start + match.index;
    const matchEnd = matchStart + match[0].length;
    const captureStart =
      side === 'before' ? matchEnd - capture.length : matchStart + match[0].indexOf(capture);
    const words = wordsIn(text, { start: captureStart, end: captureStart + capture.length });
    // "like a Shopify store": the reference starts after the article.
    while (side === 'before' && words.length > 1 && ARTICLES.has(words[0]!.text.toLowerCase())) {
      words.shift();
    }
    const ref = pickReference(text, words, side === 'before' ? 0 : words.length - 1, lex);
    if (!ref) return;
    const lower = ref.text.toLowerCase();
    if (lex.likeExclusions.has(lower) || lex.festivalSet.has(lower)) return;
    const span =
      side === 'before' ? { start: matchStart, end: ref.end } : { start: ref.start, end: matchEnd };
    const brand = knownName(lex, ref.text);
    results.push({
      reference: brand ?? ref.text,
      span,
      refSpan: { start: ref.start, end: ref.end },
    });
  };

  lex.patterns.likeRefBefore.lastIndex = 0;
  for (const match of slice.matchAll(lex.patterns.likeRefBefore)) consider(match, 'before');
  lex.patterns.likeRefAfter.lastIndex = 0;
  for (const match of slice.matchAll(lex.patterns.likeRefAfter)) consider(match, 'after');

  // One entry per reference, earliest first.
  const seen = new Set<string>();
  return results
    .sort((a, b) => a.span.start - b.span.start)
    .filter((ref) => {
      const key = ref.reference.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
