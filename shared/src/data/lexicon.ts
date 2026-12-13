/**
 * Every lexicon regex, compiled once per lexicon object (never inside a loop). The engine reads lexicon data
 * through this module.
 */
import { lexicon as defaultLexicon, type InclusionItem, type Lexicon, type LoadedWord } from '.';
import { patternRegex, termsRegex } from '../text/terms';

export interface CompiledInclusion {
  item: InclusionItem;
  included: RegExp[];
  excluded: RegExp[];
}

export interface CompiledLexicon {
  lexicon: Lexicon;
  loaded: RegExp;
  /** Lowercased term → loaded word. */
  loadedByTerm: Map<string, LoadedWord>;
  loadedById: Map<string, LoadedWord>;
  urgency: RegExp;
  vagueBudget: RegExp;
  vagueQuantities: RegExp;
  openEnded: RegExp;
  requestSignals: RegExp;
  festivals: RegExp;
  festivalSet: Set<string>;
  thirdParty: RegExp;
  pageNames: RegExp;
  /** Lowercased variant → canonical page name. */
  pageByVariant: Map<string, string>;
  features: RegExp;
  featureByTerm: Map<string, { id: string; label: string }>;
  platforms: RegExp;
  platformByLower: Map<string, string>;
  brandByLower: Map<string, string>;
  likeExclusions: Set<string>;
  stopwords: Set<string>;
  greetings: RegExp;
  keyboardMash: Set<string>;
  startWords: RegExp;
  numberWords: Map<string, number>;
  unitSlots: Map<string, string>;
  inclusions: CompiledInclusion[];
  patterns: {
    likeRefBefore: RegExp;
    likeRefAfter: RegExp;
    clone: RegExp;
    unlimitedRevisions: RegExp;
    injection: RegExp[];
    money: RegExp;
    moneyRange: RegExp;
    duration: RegExp;
    dateExplicit: RegExp;
    relativeDate: RegExp;
    quantityUnit: RegExp;
    agreement: RegExp;
    approval: RegExp;
    nonDeadlineDuration: RegExp;
  };
}

const cache = new WeakMap<Lexicon, CompiledLexicon>();

/**
 * Platform names that are also everyday words ("dukaan" is Hindi for shop): they mean the platform only when
 * written as a name, with a capital letter.
 */
const EVERYDAY_WORD_PLATFORMS = new Set(['dukaan']);

/** Whether this occurrence of a platform name, as written in the client's text, means the platform. */
export function isPlatformMention(written: string): boolean {
  return !EVERYDAY_WORD_PLATFORMS.has(written.toLowerCase()) || /^\p{Lu}/u.test(written);
}

export function compileLexicon(lexicon: Lexicon = defaultLexicon): CompiledLexicon {
  const cached = cache.get(lexicon);
  if (cached) return cached;

  const loadedByTerm = new Map<string, LoadedWord>();
  for (const word of lexicon.loadedWords) {
    for (const term of word.terms) {
      if (!loadedByTerm.has(term.toLowerCase())) loadedByTerm.set(term.toLowerCase(), word);
    }
  }
  const pageByVariant = new Map<string, string>();
  for (const page of lexicon.pageNames) {
    for (const variant of page.variants) pageByVariant.set(variant.toLowerCase(), page.name);
  }
  const featureByTerm = new Map<string, { id: string; label: string }>();
  for (const feature of lexicon.features) {
    for (const term of feature.terms) {
      featureByTerm.set(term.toLowerCase(), { id: feature.id, label: feature.label });
    }
  }
  const p = lexicon.patterns;

  const compiled: CompiledLexicon = {
    lexicon,
    loaded: termsRegex([...loadedByTerm.keys()]),
    loadedByTerm,
    loadedById: new Map(lexicon.loadedWords.map((word) => [word.id, word])),
    urgency: termsRegex(lexicon.urgency),
    vagueBudget: termsRegex(lexicon.vagueBudget),
    vagueQuantities: termsRegex(lexicon.vagueQuantities),
    openEnded: termsRegex(lexicon.openEnded),
    requestSignals: termsRegex(lexicon.requestSignals),
    festivals: termsRegex(lexicon.festivals),
    festivalSet: new Set(lexicon.festivals.map((festival) => festival.toLowerCase())),
    thirdParty: termsRegex(lexicon.thirdParty),
    pageNames: termsRegex([...pageByVariant.keys()]),
    pageByVariant,
    features: termsRegex([...featureByTerm.keys()]),
    featureByTerm,
    platforms: termsRegex(lexicon.platforms),
    platformByLower: new Map(lexicon.platforms.map((name) => [name.toLowerCase(), name])),
    brandByLower: new Map(lexicon.brands.map((name) => [name.toLowerCase(), name])),
    likeExclusions: new Set(lexicon.likeExclusions.map((word) => word.toLowerCase())),
    stopwords: new Set(lexicon.stopwords.map((word) => word.toLowerCase())),
    greetings: termsRegex(lexicon.greetings),
    keyboardMash: new Set(lexicon.keyboardMash.map((word) => word.toLowerCase())),
    startWords: termsRegex(lexicon.startWords),
    numberWords: new Map(Object.entries(lexicon.numberWords)),
    unitSlots: new Map(Object.entries(lexicon.unitSlots)),
    inclusions: lexicon.inclusions.map((item) => ({
      item,
      included: item.included.map((source) => patternRegex(source)),
      excluded: item.excluded.map((source) => patternRegex(source)),
    })),
    patterns: {
      likeRefBefore: patternRegex(p.likeRefBefore),
      likeRefAfter: patternRegex(p.likeRefAfter),
      clone: patternRegex(p.clone),
      unlimitedRevisions: patternRegex(p.unlimitedRevisions),
      injection: p.injection.map((source) => patternRegex(source)),
      money: patternRegex(p.money),
      moneyRange: patternRegex(p.moneyRange),
      duration: patternRegex(p.duration),
      dateExplicit: patternRegex(p.dateExplicit),
      relativeDate: patternRegex(p.relativeDate),
      quantityUnit: patternRegex(p.quantityUnit),
      agreement: patternRegex(p.agreement, 'iu'),
      approval: patternRegex(p.approval),
      nonDeadlineDuration: patternRegex(p.nonDeadlineDuration),
    },
  };
  cache.set(lexicon, compiled);
  return compiled;
}
