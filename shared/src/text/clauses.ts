/**
 * Splits text into sentences and clauses, so rule-based quotes can be widened from a keyword to a readable
 * excerpt. Spans always refer to the original text.
 */
import type { Span } from '../types';
import { trimSpan } from './terms';

const ABBREVIATIONS = new Set([
  'dr',
  'mr',
  'mrs',
  'ms',
  'st',
  'etc',
  'e.g',
  'i.e',
  'vs',
  'no',
  'approx',
]);

/** Sentence spans. A full stop ends a sentence only when followed by space (so "Cult.fit" stays whole). */
export function sentences(text: string, scope: Span = { start: 0, end: text.length }): Span[] {
  const result: Span[] = [];
  let start = scope.start;
  for (let i = scope.start; i < scope.end; i++) {
    const ch = text[i];
    const next = text[i + 1];
    let boundary = false;
    if (ch === '\n') boundary = true;
    else if ((ch === '!' || ch === '?') && (next === undefined || /\s/.test(next))) boundary = true;
    else if (ch === '.' && (next === undefined || /\s/.test(next) || i + 1 === scope.end)) {
      const before =
        text
          .slice(start, i)
          .match(/([\p{L}.]+)$/u)?.[1]
          ?.toLowerCase() ?? '';
      boundary =
        !ABBREVIATIONS.has(before) && !(before.length === 1 && /\p{Lu}/u.test(text[i - 1] ?? ''));
    }
    if (boundary) {
      pushTrimmed(text, result, { start, end: i + 1 });
      start = i + 1;
    }
  }
  pushTrimmed(text, result, { start, end: scope.end });
  return result;
}

/** Clauses inside sentences: also split at ", ", ";", " - " and ":" followed by space. */
export function clauses(text: string, scope?: Span): Span[] {
  const result: Span[] = [];
  for (const sentence of sentences(text, scope)) {
    let start = sentence.start;
    for (let i = sentence.start; i < sentence.end; i++) {
      const ch = text[i];
      const next = text[i + 1] ?? '';
      const isBreak =
        ((ch === ',' || ch === ';' || ch === ':') && /\s/.test(next)) ||
        (ch === '-' && text[i - 1] === ' ' && next === ' ');
      if (isBreak) {
        pushTrimmed(text, result, { start, end: i });
        start = i + 1;
      }
    }
    pushTrimmed(text, result, { start, end: sentence.end });
  }
  return result;
}

function pushTrimmed(text: string, list: Span[], span: Span): void {
  const trimmed = trimSpan(text, span);
  if (trimmed.end > trimmed.start) list.push(trimmed);
}

/** The span from `spans` that contains `inner`, or `inner` itself if none does. */
export function enclosing(spans: readonly Span[], inner: Span): Span {
  return spans.find((span) => span.start <= inner.start && inner.end <= span.end) ?? inner;
}
