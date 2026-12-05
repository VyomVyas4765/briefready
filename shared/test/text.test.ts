import { describe, expect, it } from 'vitest';
import { clauses, sentences } from '../src/text/clauses';
import { normalizeForMatch, normalizeQuote, toOriginalSpan } from '../src/text/normalize';
import { extractNumbers, numberTokens, parseValue } from '../src/text/numbers';
import { trimSpan } from '../src/text/terms';

/** Finds `needle` in the normalised copy and maps it back to the original. */
function roundTrip(original: string, needle: string): string {
  const { norm, map } = normalizeForMatch(original);
  const at = norm.indexOf(normalizeQuote(needle));
  expect(at).toBeGreaterThanOrEqual(0);
  const span = toOriginalSpan(at, at + normalizeQuote(needle).length, map);
  return original.slice(span.start, span.end);
}

describe('normalizeForMatch', () => {
  it('lowercases, straightens quotes and dashes, collapses whitespace and trims', () => {
    expect(normalizeForMatch('  Hello\u00A0 “World” —  Test\r\n ').norm).toBe(
      'hello "world" - test',
    );
  });

  it('strips zero-width and direction characters', () => {
    expect(normalizeForMatch('a\u200Bb\u200Ec\uFEFF').norm).toBe('abc');
  });

  it('maps spans back to the original text exactly', () => {
    expect(roundTrip('I  NEED a “Modern”   website', 'need a "modern" website')).toBe(
      'NEED a “Modern”   website',
    );
  });

  it('handles emoji (surrogate pairs)', () => {
    expect(roundTrip('Party 🎉🎉 website please', '🎉 website')).toBe('🎉 website');
  });

  it('handles Devanagari with combining marks', () => {
    const text = 'मुझे एक वेबसाइट चाहिए';
    expect(roundTrip(text, 'वेबसाइट चाहिए')).toBe('वेबसाइट चाहिए');
  });

  it('handles \\r\\n line breaks and U+202F', () => {
    expect(roundTrip('Line one\r\nline\u202Ftwo', 'one line two')).toBe('one\r\nline\u202Ftwo');
  });
});

describe('sentences and clauses', () => {
  const text = 'Dr. Mehta will approve. Something like Cult.fit, but simpler! Budget ₹15,000; soon';
  it('does not split abbreviations or dotted names', () => {
    expect(sentences(text).map((s) => text.slice(s.start, s.end))).toEqual([
      'Dr. Mehta will approve',
      'Something like Cult.fit, but simpler',
      'Budget ₹15,000; soon',
    ]);
  });
  it('splits clauses at commas and semicolons, but not inside numbers', () => {
    expect(clauses(text).map((s) => text.slice(s.start, s.end))).toContain('Budget ₹15,000');
    expect(clauses(text).map((s) => text.slice(s.start, s.end))).toContain('but simpler');
  });
  it('keeps balanced brackets when trimming', () => {
    const t = 'our colours are ready (blue and white).';
    const span = trimSpan(t, { start: 0, end: t.length });
    expect(t.slice(span.start, span.end)).toBe('our colours are ready (blue and white)');
  });
});

describe('numbers', () => {
  it('reads amounts the way clients write them', () => {
    expect(extractNumbers('₹15,000')).toEqual([15000]);
    expect(extractNumbers('15k')).toEqual([15000]);
    expect(extractNumbers('1.5 lakh')).toEqual([150000]);
    expect(extractNumbers('two pages')).toEqual([2]);
    expect(extractNumbers('ek page')).toEqual([1]);
  });
  it('ignores mask tokens', () => {
    expect(extractNumbers('[PHONE_1] and [NAME_2]')).toEqual([]);
  });
  it('parses ranges, applying a trailing multiplier to both ends', () => {
    expect(parseValue('10-15k')).toEqual({ low: 10000, high: 15000 });
    expect(parseValue('2-3 options')).toEqual({ low: 2, high: 3 });
    expect(parseValue('5 pages')).toEqual({ low: 5, high: 5 });
  });
  it('keeps numbers as written', () => {
    expect(numberTokens('Budget is ₹20,000 for two pages')).toEqual([
      { text: '₹20,000', value: 20000 },
      { text: 'two', value: 2 },
    ]);
  });
});
