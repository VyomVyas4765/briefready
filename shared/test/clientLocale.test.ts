/**
 * The Hindi client version: data/i18n/hi.json covers every decision-map and lexicon string it mirrors, the
 * brief reads in Hindi while the client's own words stay as written, and answers picked in Hindi apply
 * exactly like the English options.
 */
import { describe, expect, it } from 'vitest';
import {
  applyReplies,
  composeClientBrief,
  decisionMaps,
  lexicon,
  prepareTextInput,
  rulesPipeline,
  toMarkdown,
  toPlainText,
  toWhatsApp,
  type Analysis,
  type Reply,
} from '../src';
import { hi, localize, localizeQuestion } from '../src/brief/clientLocale';
import { FESTIVAL_OPTIONS, RELATIVE_DATE_OPTIONS } from '../src/derive/questions';
import { FESTIVAL_LABELS } from '../src/text/festivals';

const DEVANAGARI = /[ऀ-ॿ]/;
const asOf = new Date('2026-12-09T10:00:00Z');
const at = '2026-12-10T10:00:00.000Z';
const run = (text: string) => rulesPipeline(prepareTextInput(text), { now: asOf, id: 'hindi' });
const BAKERY =
  'Need a modern website for my bakery, like Swiggy. We need a 5 page website. Actually, a single page for now. Can we launch before Navratri?';

/** A Hindi string may equal the English only for names and numbers ("WhatsApp", "20–100"). */
function expectTranslated(
  english: readonly string[],
  hindi: readonly string[] | undefined,
  where: string,
) {
  expect(hindi, where).toBeDefined();
  expect(hindi!.length, `${where}: same number of entries`).toBe(english.length);
  hindi!.forEach((text, i) => {
    expect(text.trim(), `${where}[${i}]`).not.toBe('');
    if (!DEVANAGARI.test(text)) {
      expect(text, `${where}[${i}] is still English`).toBe(english[i]);
      expect(text, `${where}[${i}] is an English phrase`).not.toMatch(/\b[a-z]{2,} [a-z]{2,}\b/);
    }
  });
}

describe('data/i18n/hi.json covers what it mirrors', () => {
  it('every slot: label, question, options and materials', () => {
    expect(Object.keys(hi.slots).sort()).toEqual(Object.keys(decisionMaps.slots).sort());
    for (const [id, slot] of Object.entries(decisionMaps.slots)) {
      const h = hi.slots[id]!;
      expectTranslated([slot.label, slot.question], [h.label, h.question], `slots.${id}`);
      expectTranslated(slot.options, h.options, `slots.${id}.options`);
      expectTranslated(slot.materials ?? [], h.materials ?? [], `slots.${id}.materials`);
    }
  });

  it('every project type, lexicon list and festival', () => {
    expect(Object.keys(hi.projectTypes).sort()).toEqual(
      decisionMaps.projectTypes.map((t) => t.id).sort(),
    );
    for (const type of decisionMaps.projectTypes) {
      const h = hi.projectTypes[type.id]!;
      expectTranslated([type.label], [h.label], `projectTypes.${type.id}`);
      expectTranslated(type.deliverables, h.deliverables, `projectTypes.${type.id}.deliverables`);
    }
    expectTranslated(lexicon.likeAspects, hi.likeAspects, 'likeAspects');
    expect(Object.keys(hi.inclusions).sort()).toEqual(lexicon.inclusions.map((i) => i.id).sort());
    expect(Object.keys(hi.features).sort()).toEqual(lexicon.features.map((f) => f.id).sort());
    expectTranslated(
      lexicon.pageNames.map((p) => p.name),
      hi.pageNames,
      'pageNames',
    );
    expect(Object.keys(hi.loadedWords).sort()).toEqual(lexicon.loadedWords.map((w) => w.id).sort());
    for (const word of lexicon.loadedWords) {
      const h = hi.loadedWords[word.id]!;
      expectTranslated([word.ask], [h.ask], `loadedWords.${word.id}.ask`);
      expectTranslated(word.commonReadings, h.commonReadings, `loadedWords.${word.id}.readings`);
    }
    expectTranslated(FESTIVAL_OPTIONS, hi.festivalOptions, 'festivalOptions');
    expectTranslated(RELATIVE_DATE_OPTIONS, hi.relativeDateOptions, 'relativeDateOptions');
    for (const label of FESTIVAL_LABELS) expect(hi.festivals[label], label).toMatch(DEVANAGARI);
  });

  it("the brief's templates keep their placeholders", () => {
    const q = hi.brief.question;
    expect(q.contradiction).toContain('{{a}}');
    expect(q.contradiction).toContain('{{b}}');
    expect(q.like).toContain('{{reference}}');
    expect(q.festival).toMatch(/\{\{festival\}\}[^]*\{\{date\}\}/);
    expect(q.relative).toMatch(/\{\{phrase\}\}[^]*\{\{date\}\}/);
    expect(q.whenYouSay).toContain('{{phrase}}');
    expect(hi.brief.youSaid).toContain('{{text}}');
    expect(hi.brief.statusQuestions).toContain('{{count}}');
    expect(hi.brief.title).toContain('{{type}}');
    expect(hi.brief.weekOf).toContain('{{date}}');
  });
});

describe('the client version in Hindi', () => {
  const bakery = run(BAKERY);
  const doc = composeClientBrief(bakery, { locale: 'hi', date: asOf });
  const section = (id: string) => doc.sections.find((s) => s.id === id)!;
  const open = section('open').items!;

  it('says so, and its fixed words are Hindi', () => {
    expect(doc.locale).toBe('hi');
    expect(doc.title).toBe('वेबसाइट का ब्रीफ़');
    expect(doc.statusLine).toMatch(/^आपके देखने के लिए ड्राफ़्ट · जवाब देने के लिए \d+ सवाल$/);
    expect(doc.date).toBe('9 दिसंबर 2026');
    for (const s of doc.sections.filter((s) => s.id !== 'original')) {
      expect(s.heading, s.id).toMatch(DEVANAGARI);
    }
    expect(section('nextStep').text).toMatch(DEVANAGARI);
  });

  it('asks every question in Hindi, with Hindi options', () => {
    for (const item of open.filter((i) => i.question)) {
      expect(item.text, item.id).toMatch(DEVANAGARI);
      expect(item.question, item.id).toMatch(DEVANAGARI);
    }
    const deadline = open.find((i) => i.id === 'q-unclear-deadline')!;
    expect(deadline.question).toBe('नवरात्रि: 30 सितंबर 2027। क्या आपको यह उससे पहले लाइव चाहिए?');
    expect(deadline.options).toEqual(hi.festivalOptions);
    const swiggy = run('Need an ordering app like Swiggy for my restaurant.');
    const like = swiggy.questions.find((q) => q.source.type === 'like')!;
    expect(localizeQuestion(like, swiggy, 'hi')).toBe('Swiggy में आपको क्या पसंद है?');
    expect(like.options.map((o) => localize('hi', o))).toEqual(hi.likeAspects);
  });

  it("keeps the client's own words as written", () => {
    const deadline = open.find((i) => i.id === 'q-unclear-deadline')!;
    expect(deadline.detail).toBe('आपने कहा “Can we launch before Navratri”');
    expect(section('original').text).toBe(BAKERY);
    const contradiction = open.find((i) => i.id.startsWith('q-contradiction-'));
    if (contradiction) {
      expect(contradiction.question).toMatch(/^पहले आपने "/);
      expect(contradiction.options!.join(' ')).not.toMatch(DEVANAGARI);
    }
  });

  it('exports with Hindi labels', () => {
    const text = toPlainText(doc);
    expect(text).toContain('विकल्प:');
    expect(text).toContain('BriefReady से तैयार · 9 दिसंबर 2026');
    expect(text).not.toMatch(/Options:|Please send:|Prepared with/);
    expect(toMarkdown(doc)).toContain('- विकल्प:');
    expect(toWhatsApp(doc)).toContain('*कोटेशन से पहले*');
  });

  it('leaves the English version exactly as before', () => {
    const english = composeClientBrief(bakery, { date: asOf });
    expect(english.locale).toBeUndefined();
    expect(composeClientBrief(bakery, { locale: 'en', date: asOf })).toEqual(english);
    expect(toPlainText(english)).toContain('Options:');
  });

  it('localizes "Label: a, b" only when every part is known', () => {
    expect(localize('hi', 'Pages: Home, About')).toBe('पेज: होम, अबाउट');
    expect(localize('hi', 'Pages: Home, Our story')).toBe('Pages: Home, Our story');
    expect(localize('en', 'Budget')).toBe('Budget');
  });
});

describe('answers picked in the Hindi version', () => {
  const bakery = run(BAKERY);
  const doc = composeClientBrief(bakery, { locale: 'hi' });
  const hindiOption = (questionId: string, choice: number) =>
    doc.sections.find((s) => s.id === 'open')!.items!.find((i) => i.id === questionId)!.options![
      choice
    ]!;
  const reply = (questionId: string, text: string, choice?: number): Reply => ({
    id: `link-${questionId}`,
    questionId,
    question: 'सवाल',
    text,
    ...(choice !== undefined ? { choice } : {}),
    at,
  });
  const apply = (r: Reply): Analysis => applyReplies(bakery, [r], { now: new Date(at) }).analysis;
  const pointIn = (a: Analysis, slotId: string) => a.points.find((p) => p.slotId === slotId)!;

  it('apply like the English option, quoting the Hindi words', () => {
    const deadline = pointIn(
      apply(reply('q-unclear-deadline', hindiOption('q-unclear-deadline', 0), 0)),
      'deadline',
    );
    expect(deadline).toMatchObject({
      status: 'confirmed',
      statement: 'Live before 30 September 2027 (Navratri)',
    });
    expect(deadline.quotes[0]!.text).toBe('हाँ, उससे पहले');

    const budget = pointIn(
      apply(reply('q-missing-budget', hindiOption('q-missing-budget', 1), 1)),
      'budget',
    );
    expect(budget.statement).toBe('Budget: ₹10,000–25,000');
  });

  it('"not sure" in Hindi leaves the point open', () => {
    const notSure = hindiOption('q-missing-budget', 4);
    expect(notSure).toBe('अभी पक्का नहीं');
    const picked = apply(reply('q-missing-budget', notSure, 4));
    expect(pointIn(picked, 'budget').status).toBe('unclear');
    const typed = apply(reply('q-unclear-deadline', 'पता नहीं अभी'));
    expect(pointIn(typed, 'deadline').status).toBe('unclear');
  });

  it('"a different date" in Hindi stays open, like the English one', () => {
    const different = apply(reply('q-unclear-deadline', 'कोई और तारीख़', 3));
    expect(pointIn(different, 'deadline').status).toBe('unclear');
  });
});
