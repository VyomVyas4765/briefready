/**
 * Matching runs on a normalised copy of the text; display always uses the original. The offset map lets a
 * match in the normalised copy be turned back into an exact span of the original.
 */
import type { Span } from '../types';

const STRIP = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/u;
const SINGLE_QUOTES = /[‘’‚′]/u;
const DOUBLE_QUOTES = /[“”„″]/u;
const DASHES = /[–—‒−]/u;
const SPACE_LIKE = /[\u00A0\u202F]/u;
const WHITESPACE = /\s/u;

function mapChar(ch: string): string {
  if (SPACE_LIKE.test(ch)) return ' ';
  if (SINGLE_QUOTES.test(ch)) return "'";
  if (DOUBLE_QUOTES.test(ch)) return '"';
  if (DASHES.test(ch)) return '-';
  return ch.toLocaleLowerCase('en-IN');
}

export interface Normalized {
  norm: string;
  /** map[i] is the index in the original text of norm[i] (UTF-16 units). */
  map: number[];
}

export function normalizeForMatch(original: string): Normalized {
  let norm = '';
  const map: number[] = [];
  let index = 0;
  for (const ch of original) {
    const at = index;
    index += ch.length;
    if (STRIP.test(ch)) continue;
    const mapped = mapChar(ch);
    if (WHITESPACE.test(mapped)) {
      // Collapse runs of whitespace and drop leading whitespace.
      if (norm.length === 0 || norm.endsWith(' ')) continue;
      norm += ' ';
      map.push(at);
      continue;
    }
    for (let unit = 0; unit < mapped.length; unit++) {
      norm += mapped[unit];
      map.push(at + Math.min(unit, ch.length - 1));
    }
  }
  if (norm.endsWith(' ')) {
    norm = norm.slice(0, -1);
    map.pop();
  }
  return { norm, map };
}

/** Converts a [start, end) range in the normalised text to the matching span of the original text. */
export function toOriginalSpan(normStart: number, normEnd: number, map: number[]): Span {
  const start = map[normStart];
  const last = map[normEnd - 1];
  if (start === undefined || last === undefined || normEnd <= normStart) {
    throw new RangeError(`Normalised range ${normStart}-${normEnd} is out of bounds`);
  }
  return { start, end: last + 1 };
}

/** Applies the same normalisation to a quote, for comparison. */
export function normalizeQuote(quote: string): string {
  return normalizeForMatch(quote).norm;
}
