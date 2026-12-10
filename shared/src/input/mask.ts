/**
 * Masks contact details in the browser before any text leaves the device: emails, phone numbers, UPI ids,
 * chat sender names and self-introduced names. The same value always gets the same token within one input,
 * and only the browser keeps the map back to the originals.
 */
import { decisionMaps, lexicon as defaultLexicon, type Lexicon } from '../data';
import { escapeRegExp } from '../text/terms';

export type MaskKind = 'EMAIL' | 'PHONE' | 'UPI' | 'NAME';
export type MaskCounts = Record<MaskKind, number>;

export interface MaskResult {
  masked: string;
  /** Token → original value. Device only. */
  maskMap: Record<string, string>;
  /** Distinct tokens of each kind. */
  counts: MaskCounts;
}

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const UPI =
  /[\w.-]{2,}@(?:okaxis|oksbi|okhdfcbank|okicici|ybl|ibl|axl|paytm|upi|apl|[a-z]{2,10})(?![\w-]|\.\w)/gi;
const PHONE_IN = /(?<![\d₹])(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?![\d,])/g;
const PHONE_ANY =
  /(?<![\d₹])(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{3,5}(?![\d,])/g;
const SELF_INTRO =
  /(?<![\p{L}])([Mm]y name is|[Ii] am|[Ii]['’]m|[Tt]his is|[Mm]era naam|[Mm]ain)\s+(\p{Lu}\p{Ll}+(?:\s\p{Lu}\p{Ll}+)?)/gu;
const TOKEN = /\[(EMAIL|PHONE|UPI|NAME)_\d+\]/g;
/** Words after a place, not a person: "Jaipur mein", "Delhi se", "Pune ka", "Indore based". */
const PLACE_AFTER = /^\s+(?:mein|me|se|ka|ki|ke|tak|par|pe|wala|wali|waale|based)(?![\p{L}])/iu;

const CALENDAR_WORDS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];
const EXTRA_SKIP = ['looking', 'from', 'interested', 'planning', 'very', 'urgent'];

let nameSkipList: Set<string> | undefined;

/** Words that look like a name after "I am" / "main" but aren't (stopwords, festivals, brands, pages…). */
function getNameSkipList(lex: Lexicon): Set<string> {
  if (lex === defaultLexicon && nameSkipList) return nameSkipList;
  const skip = new Set<string>([...CALENDAR_WORDS, ...EXTRA_SKIP]);
  const add = (values: readonly string[]) => {
    for (const value of values) skip.add(value.toLowerCase().split(/\s+/)[0] ?? '');
  };
  add(lex.stopwords);
  add(lex.greetings);
  add(lex.festivals);
  add(lex.brands);
  for (const page of lex.pageNames) add(page.variants);
  for (const type of decisionMaps.projectTypes) add(type.typeKeywords);
  if (lex === defaultLexicon) nameSkipList = skip;
  return skip;
}

export interface Masker {
  mask(text: string): string;
  readonly maskMap: Record<string, string>;
  counts(): MaskCounts;
}

/** A masker whose tokens stay stable across several texts (e.g. every message in one chat). */
export function createMasker(
  options: { senderNames?: readonly string[]; lexicon?: Lexicon } = {},
): Masker {
  const lex = options.lexicon ?? defaultLexicon;
  const maskMap: Record<string, string> = {};
  const byKey = new Map<string, string>();
  const totals: MaskCounts = { EMAIL: 0, PHONE: 0, UPI: 0, NAME: 0 };

  const tokenFor = (kind: MaskKind, value: string, key = value.toLowerCase()): string => {
    const mapKey = `${kind}:${key}`;
    const existing = byKey.get(mapKey);
    if (existing) return existing;
    totals[kind] += 1;
    const token = `[${kind}_${totals[kind]}]`;
    byKey.set(mapKey, token);
    maskMap[token] = value;
    return token;
  };

  const senderPatterns = (options.senderNames ?? [])
    .map((name) => name.trim())
    .filter((name) => name.length > 1 && name.toLowerCase() !== 'you')
    .sort((a, b) => b.length - a.length)
    .map((name) => ({
      name,
      regex: new RegExp(
        `(?<![\\p{L}\\p{M}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{M}\\p{N}])`,
        'giu',
      ),
    }));

  const skip = getNameSkipList(lex);

  return {
    maskMap,
    counts: () => ({ ...totals }),
    mask(text: string): string {
      let out = text.replace(EMAIL, (match) => {
        const trimmed = match.replace(/[.,]+$/, '');
        return tokenFor('EMAIL', trimmed) + match.slice(trimmed.length);
      });
      out = out.replace(UPI, (match) => tokenFor('UPI', match));
      const phone = (match: string) => {
        const digits = match.replace(/\D/g, '');
        if (digits.length < 10) return match;
        return tokenFor('PHONE', match.trim(), digits.slice(-10));
      };
      out = out.replace(PHONE_IN, phone);
      out = out.replace(PHONE_ANY, phone);
      for (const { name, regex } of senderPatterns) {
        out = out.replace(regex, () => tokenFor('NAME', name));
      }
      out = out.replace(
        SELF_INTRO,
        (match: string, _intro: string, name: string, offset: number, whole: string) => {
          const first = name.split(/\s/)[0]?.toLowerCase() ?? '';
          if (skip.has(first)) return match;
          // "Main Jaipur mein…" is "in Jaipur", not "I am Jaipur": a place, followed by a postposition.
          if (PLACE_AFTER.test(whole.slice(offset + match.length))) return match;
          return match.slice(0, match.length - name.length) + tokenFor('NAME', name);
        },
      );
      return out;
    },
  };
}

/** Masks one text. */
export function mask(
  text: string,
  options: { senderNames?: readonly string[]; lexicon?: Lexicon } = {},
): MaskResult {
  const masker = createMasker(options);
  const masked = masker.mask(text);
  return { masked, maskMap: masker.maskMap, counts: masker.counts() };
}

/** Puts the original values back (browser only: for display and exports). */
export function unmask(
  text: string,
  maskMap: Readonly<Record<string, string>> | undefined,
): string {
  if (!maskMap) return text;
  return text.replace(TOKEN, (token) => maskMap[token] ?? token);
}

/** True if the text contains a mask token, e.g. "[PHONE_1]". */
export function hasMaskToken(text: string): boolean {
  TOKEN.lastIndex = 0;
  const found = TOKEN.test(text);
  TOKEN.lastIndex = 0;
  return found;
}
