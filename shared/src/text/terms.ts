/**
 * Term and pattern matching helpers. Word boundaries are Unicode-aware, because `\b` in JavaScript only
 * understands ASCII letters and fails on Devanagari.
 */
import type { Span } from '../types';

export interface Match extends Span {
  text: string;
}

const LETTER_BEFORE = '(?<![\\p{L}\\p{M}\\p{N}])';
const LETTER_AFTER = '(?![\\p{L}\\p{M}\\p{N}])';

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * One case-insensitive regex for a list of terms, longest first (so "web app" wins over "app"), with
 * Unicode word boundaries. Whitespace inside a term matches any run of spaces.
 */
export function termsRegex(terms: readonly string[]): RegExp {
  const unique = [...new Set(terms.map((term) => term.trim().toLowerCase()).filter(Boolean))];
  unique.sort((a, b) => b.length - a.length);
  const body = unique.map((term) => escapeRegExp(term).replace(/\s+/g, '\\s+')).join('|');
  return new RegExp(`${LETTER_BEFORE}(?:${body})${LETTER_AFTER}`, 'giu');
}

/** Compiles a lexicon pattern string (JavaScript regex source) with the lexicon's default flags. */
export function patternRegex(source: string, flags = 'giu'): RegExp {
  return new RegExp(source, flags);
}

/** All non-overlapping matches of a global regex, with spans. Optional offset shifts the spans. */
export function findAll(regex: RegExp, text: string, offset = 0): Match[] {
  const matches: Match[] = [];
  regex.lastIndex = 0;
  for (const m of text.matchAll(regex)) {
    if (m[0].length === 0) continue;
    const start = (m.index ?? 0) + offset;
    matches.push({ start, end: start + m[0].length, text: m[0] });
  }
  return matches;
}

export function overlaps(a: Span, b: Span): boolean {
  return a.start < b.end && b.start < a.end;
}

export function contains(outer: Span, inner: Span): boolean {
  return outer.start <= inner.start && inner.end <= outer.end;
}

const TRIM_CHARS = /[\s,;:.!?"'“”‘’-]/u;

/**
 * Trims whitespace and surrounding punctuation from a span of `text`. Brackets are kept when they are
 * balanced inside the span ("ready (blue and white)") and mask tokens keep theirs ("[NAME_1]").
 */
export function trimSpan(text: string, span: Span): Span {
  let { start, end } = span;
  const count = (ch: string) => [...text.slice(start, end)].filter((c) => c === ch).length;
  for (let changed = true; changed && start < end;) {
    changed = false;
    while (start < end && TRIM_CHARS.test(text[start] ?? '')) {
      start++;
      changed = true;
    }
    while (end > start && TRIM_CHARS.test(text[end - 1] ?? '')) {
      end--;
      changed = true;
    }
    if (text[start] === '(' && count('(') > count(')')) {
      start++;
      changed = true;
    }
    if (text[end - 1] === ')' && count(')') > count('(')) {
      end--;
      changed = true;
    }
  }
  // A clause that stops just before its closing bracket gets it back.
  if (text[end] === ')' && count('(') > count(')')) end++;
  return { start, end };
}

/** Lowercase words made of letters, marks and digits. */
export function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
}

/** Very light stemming, enough to match "pages"/"page" and "booking"/"book". */
export function stem(word: string): string {
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith('es') && !word.endsWith('ses')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

/** Content words: lowercased, stopwords removed, stemmed. */
export function contentWords(text: string, stopwords: ReadonlySet<string>): string[] {
  return words(text)
    .filter((word) => !stopwords.has(word))
    .map(stem);
}

export function capitalize(text: string): string {
  return text.length === 0 ? text : text[0]!.toLocaleUpperCase('en-IN') + text.slice(1);
}
