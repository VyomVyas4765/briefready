/**
 * Reads numbers the way clients write them: "15k", "₹15,000", "1.5 lakh", "two", "ek", "2-3 options".
 * Used to check that no number appears in a statement unless it is in the client's words.
 */
import { lexicon as defaultLexicon, type Lexicon } from '../data';

const ENGLISH_NUMBERS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
  thousand: 1000,
  single: 1,
  double: 2,
  couple: 2,
};

const MULTIPLIERS: Record<string, number> = {
  k: 1_000,
  thousand: 1_000,
  hazar: 1_000,
  hazaar: 1_000,
  hajar: 1_000,
  lakh: 100_000,
  lakhs: 100_000,
  lac: 100_000,
  lacs: 100_000,
  crore: 10_000_000,
  crores: 10_000_000,
  cr: 10_000_000,
};

const DIGITS =
  /(\d[\d,]*(?:\.\d+)?)(?:\s?(k|thousand|hazaa?r|hajar|lakhs?|lacs?|crores?|cr)(?![\p{L}]))?/giu;
const MASK_TOKEN = /\[(?:EMAIL|PHONE|UPI|NAME)_\d+\]/g;

let wordValues: Map<string, number> | undefined;

function numberWordValues(lexicon: Lexicon): Map<string, number> {
  if (lexicon === defaultLexicon && wordValues) return wordValues;
  const values = new Map<string, number>(Object.entries(ENGLISH_NUMBERS));
  for (const [word, value] of Object.entries(lexicon.numberWords))
    values.set(word.toLowerCase(), value);
  if (lexicon === defaultLexicon) wordValues = values;
  return values;
}

/** Parses "15,000" / "1.5" plus an optional multiplier word. */
export function parseAmount(digits: string, multiplier?: string): number {
  const base = Number.parseFloat(digits.replace(/,/g, ''));
  const factor = multiplier ? (MULTIPLIERS[multiplier.toLowerCase()] ?? 1) : 1;
  return Math.round(base * factor * 100) / 100;
}

/** Every number value in the text (digits with multipliers, and number words). Mask tokens are ignored. */
export function extractNumbers(text: string, lexicon: Lexicon = defaultLexicon): number[] {
  const clean = text.replace(MASK_TOKEN, ' ');
  const values: number[] = [];
  for (const m of clean.matchAll(DIGITS)) {
    if (m[1]) values.push(parseAmount(m[1], m[2]));
  }
  const words = numberWordValues(lexicon);
  let previousWasNumber = false;
  for (const word of clean.toLowerCase().match(/[\p{L}]+/gu) ?? []) {
    const value = words.get(word);
    const multiplier = WORD_MULTIPLIERS[word];
    if (multiplier && previousWasNumber && values.length) {
      // "ten thousand" is 10,000, not 10 and 1,000.
      values[values.length - 1] = values[values.length - 1]! * multiplier;
    } else if (value !== undefined) {
      values.push(value);
    } else if (multiplier && !DIGIT_BEFORE.test(clean)) {
      values.push(multiplier);
    }
    previousWasNumber = value !== undefined || (multiplier !== undefined && previousWasNumber);
  }
  return values;
}

/** Words that multiply the number word before them ("two hundred", "ten thousand", "do lakh"). */
const WORD_MULTIPLIERS: Record<string, number> = {
  hundred: 100,
  thousand: 1_000,
  hazar: 1_000,
  hazaar: 1_000,
  lakh: 100_000,
  lakhs: 100_000,
  crore: 10_000_000,
  crores: 10_000_000,
};
/** "thousand" after digits is already read by the digit pattern ("15 thousand"). */
const DIGIT_BEFORE = /\d\s?(?:hundred|thousand|hazaa?r|lakhs?|crores?)/i;

/** Numbers as written in the text ("₹20,000", "two"), each with its value. */
export function numberTokens(
  text: string,
  lexicon: Lexicon = defaultLexicon,
): { text: string; value: number }[] {
  const clean = text.replace(MASK_TOKEN, (token) => ' '.repeat(token.length));
  const tokens: { text: string; value: number }[] = [];
  for (const m of clean.matchAll(DIGITS)) {
    if (!m[1] || m.index === undefined) continue;
    let start = m.index;
    if (clean[start - 1] === '₹') start--;
    tokens.push({
      text: text.slice(start, m.index + m[0].length).trim(),
      value: parseAmount(m[1], m[2]),
    });
  }
  const words = numberWordValues(lexicon);
  for (const m of clean.matchAll(/[\p{L}]+/gu)) {
    const value = words.get(m[0].toLowerCase());
    if (value !== undefined) tokens.push({ text: m[0], value });
  }
  return tokens;
}

/** The value of a single quantity or amount phrase, with ranges as [low, high]. */
export function parseValue(
  phrase: string,
  lexicon: Lexicon = defaultLexicon,
): { low: number; high: number } | undefined {
  const clean = phrase.replace(MASK_TOKEN, ' ');
  const range =
    /(\d[\d,]*(?:\.\d+)?)\s?(k|thousand|lakhs?|lacs?)?\s?(?:-|–|to|se)\s?(?:₹|rs\.?)?\s?(\d[\d,]*(?:\.\d+)?)\s?(k|thousand|lakhs?|lacs?|crores?)?/iu.exec(
      clean,
    );
  if (range?.[1] && range[3]) {
    const highMultiplier = range[4];
    const low = parseAmount(range[1], range[2] ?? highMultiplier);
    const high = parseAmount(range[3], highMultiplier);
    return { low: Math.min(low, high), high: Math.max(low, high) };
  }
  const values = extractNumbers(clean, lexicon);
  const first = values[0];
  return first === undefined ? undefined : { low: first, high: first };
}
