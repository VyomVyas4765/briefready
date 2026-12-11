/**
 * The client version of the brief in Hindi. The fixed parts (headings, topic names, the decision maps'
 * questions and options, what to send) come from data/i18n/hi.json, which mirrors the decision maps and the
 * lexicon by id and position. The client's own words are never translated, and AI-written statements that
 * have no fixed Hindi form keep their English wording (the brief shows the client's words beside them).
 */
import hiJson from '../../../data/i18n/hi.json' with { type: 'json' };
import { decisionMaps, getSlot, lexicon } from '../data';
import { FESTIVAL_OPTIONS, likeReferenceOf, RELATIVE_DATE_OPTIONS } from '../derive/questions';
import { nextFestival } from '../text/festivals';
import { resolveRelativeDate, type RelativeDate } from '../text/relativeDates';
import type { Analysis, BriefItem, Question } from '../types';

export type BriefLocale = 'en' | 'hi';
export const BRIEF_LOCALES: readonly BriefLocale[] = ['en', 'hi'];

type Tag = NonNullable<BriefItem['tag']>;

export interface HiData {
  slots: Record<
    string,
    { label: string; question: string; options: string[]; materials?: string[] }
  >;
  projectTypes: Record<string, { label: string; deliverables: string[] }>;
  likeAspects: string[];
  inclusions: Record<string, string>;
  features: Record<string, string>;
  pageNames: string[];
  loadedWords: Record<string, { ask: string; commonReadings: string[] }>;
  festivals: Record<string, string>;
  festivalOptions: string[];
  relativeDateOptions: string[];
  brief: {
    headings: Record<
      'understood' | 'scope' | 'open' | 'materials' | 'signoff' | 'nextStep' | 'original',
      string
    >;
    understoodIntro: string;
    inclusion: Record<'included' | 'client_provides' | 'not_needed', string>;
    scopeUsual: string;
    youSaid: string;
    youTold: string;
    alsoToAgree: string;
    topic: Record<'contradiction' | 'user' | 'fallback', string>;
    nextStepQuestions: string;
    nextStepConfirm: string;
    statusLine: string;
    statusQuestions: string;
    signoff: Record<'approval' | 'revisions' | 'done' | 'doneDetail' | 'toBeAgreed', string>;
    question: Record<'contradiction' | 'like' | 'festival' | 'relative' | 'whenYouSay', string>;
    title: string;
    projectTitle: string;
    weekOf: string;
    tags: Record<Tag, string>;
    labels: Record<
      'options' | 'pleaseSend' | 'preparedBy' | 'footerBy' | 'footer' | 'fullBriefAttached',
      string
    >;
  };
}

export const hi = hiJson as unknown as HiData;

/** "{{name}}" placeholders filled in. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (whole, key: string) =>
    key in values ? String(values[key]) : whole,
  );
}

let dictionary: Map<string, string> | undefined;

/** English → Hindi for every fixed data string, built once on first use. */
function hindiDictionary(): Map<string, string> {
  if (dictionary) return dictionary;
  const map = new Map<string, string>();
  const pair = (en: string | undefined, hiText: string | undefined) => {
    if (en && hiText && !map.has(en)) map.set(en, hiText);
  };
  const pairs = (en: readonly string[] = [], hiList: readonly string[] = []) =>
    en.forEach((text, index) => pair(text, hiList[index]));
  for (const [id, slot] of Object.entries(decisionMaps.slots)) {
    const h = hi.slots[id];
    pair(slot.label, h?.label);
    pair(slot.question, h?.question);
    pairs(slot.options, h?.options);
    pairs(slot.materials, h?.materials);
  }
  for (const type of decisionMaps.projectTypes) {
    const h = hi.projectTypes[type.id];
    pair(type.label, h?.label);
    pairs(type.deliverables, h?.deliverables);
  }
  pairs(lexicon.likeAspects, hi.likeAspects);
  for (const item of lexicon.inclusions) pair(item.label, hi.inclusions[item.id]);
  for (const feature of lexicon.features) pair(feature.label, hi.features[feature.id]);
  pairs(
    lexicon.pageNames.map((page) => page.name),
    hi.pageNames,
  );
  for (const word of lexicon.loadedWords) {
    const h = hi.loadedWords[word.id];
    pair(word.ask, h?.ask);
    pairs(word.commonReadings, h?.commonReadings);
  }
  pairs(FESTIVAL_OPTIONS, hi.festivalOptions);
  pairs(RELATIVE_DATE_OPTIONS, hi.relativeDateOptions);
  dictionary = map;
  return map;
}

/**
 * A fixed string (a topic, an option, a page name) in the brief's language: whole, or as "Label: a, b"
 * when each part is known ("Pages: Home, About" → "पेज: होम, अबाउट"). Anything else stays as written.
 */
export function localize(locale: BriefLocale | undefined, text: string): string {
  if (locale !== 'hi') return text;
  const map = hindiDictionary();
  const whole = map.get(text) ?? map.get(text.trim());
  if (whole) return whole;
  const labelled = /^([^:]+):\s*(.+)$/.exec(text);
  if (labelled) {
    const label = map.get(labelled[1]!.trim());
    const parts = labelled[2]!.split(/,\s*/);
    const translated = parts.map((part) => map.get(part.trim()));
    if (label && translated.every(Boolean)) return `${label}: ${translated.join(', ')}`;
  }
  return text;
}

/** "30 September 2027" / "30 सितंबर 2027". */
export function formatDayIn(locale: BriefLocale | undefined, date: Date): string {
  return new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

/** A resolved relative date in Hindi: "शुक्रवार, 18 दिसंबर 2026", "14 दिसंबर 2026 वाला हफ़्ता", "मार्च 2027". */
export function describeRelativeDateHi(date: RelativeDate): string {
  if (date.precision === 'month') {
    return new Intl.DateTimeFormat('hi-IN', { month: 'long', year: 'numeric' }).format(date.date);
  }
  if (date.precision === 'week')
    return fill(hi.brief.weekOf, { date: formatDayIn('hi', date.date) });
  return new Intl.DateTimeFormat('hi-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date.date);
}

const WHEN_YOU_SAY = /^When you say "(.+)", what do you mean\?$/;
const CONTRADICTION = /^Earlier you mentioned "/;

/** A question as the client reads it in Hindi; questions the user wrote or edited stay as they are. */
export function localizeQuestion(
  question: Question,
  analysis: Analysis,
  locale: BriefLocale | undefined,
): string {
  if (locale !== 'hi' || question.edited || question.source.type === 'user') return question.text;
  const whole = localize(locale, question.text);
  if (whole !== question.text) return whole;
  const q = hi.brief.question;
  if (question.source.type === 'contradiction' && CONTRADICTION.test(question.text)) {
    const [a, b] = question.options;
    if (a && b) return fill(q.contradiction, { a, b });
  }
  const target = analysis.points.find((p) => p.id === question.source.refId);
  if (question.source.type === 'like' && target) {
    const reference = likeReferenceOf(target);
    if (reference) return fill(q.like, { reference });
  }
  const said = target?.quotes.find((quote) => !quote.replyId)?.text ?? target?.statement;
  if (target && said && question.options[0] === FESTIVAL_OPTIONS[0]) {
    const festival = nextFestival(said, new Date(analysis.createdAt));
    if (festival) {
      return fill(q.festival, {
        festival: hi.festivals[festival.label] ?? festival.label,
        date: formatDayIn('hi', festival.date),
      });
    }
  }
  if (target && said && question.options[0] === RELATIVE_DATE_OPTIONS[0]) {
    const relative = resolveRelativeDate(said, new Date(analysis.createdAt));
    if (relative) {
      const phrase = relative.phrase.charAt(0).toUpperCase() + relative.phrase.slice(1);
      return fill(q.relative, { phrase, date: describeRelativeDateHi(relative) });
    }
  }
  const when = WHEN_YOU_SAY.exec(question.text);
  if (when) return fill(q.whenYouSay, { phrase: when[1]! });
  return question.text;
}

/** The brief's title in Hindi when the engine named it ("Website brief" → "वेबसाइट का ब्रीफ़"). */
export function localizeTitle(locale: BriefLocale | undefined, title: string): string {
  if (locale !== 'hi') return title;
  if (title === 'Project brief') return hi.brief.projectTitle;
  const type = decisionMaps.projectTypes.find((t) => title === `${t.label} brief`);
  return type
    ? fill(hi.brief.title, { type: hi.projectTypes[type.id]?.label ?? type.label })
    : title;
}

/** A slot's name in the brief's language ("Budget" → "बजट"). */
export function slotLabelIn(locale: BriefLocale | undefined, slotId: string): string | undefined {
  const label = getSlot(slotId)?.label;
  return label === undefined ? undefined : localize(locale, label);
}

/** Fixed words of the text exports and the PDF, in the brief's language. */
export function docLabels(locale: BriefLocale | undefined) {
  if (locale === 'hi') {
    const l = hi.brief.labels;
    return {
      options: l.options,
      pleaseSend: l.pleaseSend,
      preparedBy: (by: string, date: string) => fill(l.preparedBy, { by, date }),
      footer: (by: string | undefined, date: string) =>
        by ? fill(l.footerBy, { by, date }) : fill(l.footer, { date }),
      fullBriefAttached: l.fullBriefAttached,
      tag: (tag: Tag) => hi.brief.tags[tag],
    };
  }
  return {
    options: 'Options:',
    pleaseSend: 'Please send:',
    preparedBy: (by: string, date: string) => `Prepared by ${by} · ${date}`,
    footer: (by: string | undefined, date: string) =>
      by ? `Prepared by ${by} with BriefReady · ${date}` : `Prepared with BriefReady · ${date}`,
    fullBriefAttached: '(full brief attached)',
    tag: (tag: Tag) => tag as string,
  };
}
