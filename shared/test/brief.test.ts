import { describe, expect, it } from 'vitest';
import {
  checkEdit,
  checkReply,
  composeBrief,
  composeClientBrief,
  composeImprovedRequest,
  coreMissing,
  deliverableLabel,
  isHedged,
  deriveAll,
  keepAsAssumption,
  prepareTextInput,
  rulesPipeline,
  toMarkdown,
  toPlainText,
  toWhatsApp,
} from '../src';
import { prepareSample, samples } from './helpers';

const fixedDate = new Date('2026-12-05T10:00:00Z');
const sample = (id: string) =>
  rulesPipeline(prepareSample(samples.find((s) => s.id === id)!).input, {
    now: fixedDate,
    id: `sample-${id}`,
    mode: samples.find((s) => s.id === id)!.mode,
  });

describe('composeBrief', () => {
  it('puts the sections in the agreed order', () => {
    const doc = composeBrief(sample('detailed-ready'));
    expect(doc.sections.map((s) => s.id)).toEqual([
      'summary',
      'original',
      'confirmed',
      'unclear',
      'missing',
      'checklist',
      'questions',
      'materials',
      'inclusions',
      'signoff',
    ]);
  });

  it('builds the summary only from confirmed facts and counts', () => {
    const doc = composeBrief(sample('modern-website'));
    expect(doc.sections[0]?.text).toBe(
      "The client wants a website. 1 detail is confirmed, 2 need clarifying and 12 decisions are still open. It isn't ready to quote yet.",
    );
  });

  it('never summarises a hedged deliverable as something the client wants', () => {
    const base = sample('modern-website');
    const point = base.points.find((p) => p.status === 'confirmed' && p.kind === 'deliverable')!;
    const hedged = { ...point, id: 'p-hedged', statement: 'The client might want an app later.' };
    const doc = composeBrief(deriveAll({ ...base, points: [...base.points, hedged] }));
    const summary = doc.sections.find((s) => s.id === 'summary')!.text!;
    expect(summary).toMatch(/^The client wants a website\. /);
    expect(summary).not.toMatch(/might|app later/);
  });

  it('falls back to the project type when no deliverable is confirmed', () => {
    const base = sample('modern-website');
    const analysis = deriveAll({
      ...base,
      points: base.points.map((p) =>
        p.kind === 'deliverable' ? keepAsAssumption(p, 'A website with booking, ₹80,000') : p,
      ),
    });
    const summary = composeBrief(analysis).sections.find((s) => s.id === 'summary')!.text!;
    expect(summary).toMatch(/^This is a website project\. /);
  });

  it('counts core Missing decisions only, the same in the brief and in coreMissing', () => {
    const analysis = sample('modern-website');
    const doc = composeBrief(analysis);
    expect(analysis.missing.some((m) => m.tier === 'extra')).toBe(true);
    expect(doc.sections.find((s) => s.id === 'missing')!.items).toHaveLength(
      coreMissing(analysis).length,
    );
    expect(doc.sections[0]?.text).toContain(
      `${coreMissing(analysis).length} decisions are still open`,
    );
  });

  it('reads naturally when a deliverable is phrased as "Need a …."', () => {
    const base = sample('modern-website');
    const point = base.points.find((p) => p.status === 'confirmed' && p.kind === 'deliverable')!;
    const analysis = deriveAll({
      ...base,
      points: base.points.map((p) =>
        p.id === point.id ? { ...p, statement: 'Need a website like Zomato, with ordering.' } : p,
      ),
    });
    const doc = composeBrief(analysis);
    const summary = doc.sections.find((s) => s.id === 'summary')!.text!;
    expect(summary).toMatch(/^The client wants a website like Zomato, with ordering\. /);
    expect(summary).not.toMatch(/wants need|\.\./);
  });

  it('uses client wording in client mode', () => {
    const doc = composeBrief(sample('client-yoga'));
    expect(doc.sections[0]?.text).toMatch(/^Your request asks for a website\./);
    expect(doc.sections.map((s) => s.heading)).toContain('Questions a freelancer will ask you');
    expect(doc.sections.map((s) => s.id)).not.toContain('materials');
  });

  it('leaves out the original request when the preference is off, and adds assumptions and notes', () => {
    const analysis = sample('modern-website');
    const withAssumption = deriveAll({
      ...analysis,
      notes: 'Agreed on a call to keep it simple.',
      points: [
        ...analysis.points,
        keepAsAssumption(analysis.points[0]!, 'A 3-page website', 'Agreed on call'),
      ],
    });
    const doc = composeBrief(withAssumption, { includeOriginal: false });
    const ids = doc.sections.map((s) => s.id);
    expect(ids).not.toContain('original');
    expect(ids.slice(-2)).toEqual(['assumptions', 'notes']);
  });

  it('unmasks contact details only when asked', () => {
    const analysis = rulesPipeline(prepareTextInput('Need a website ASAP, call me on 9876543210'));
    const masked = composeBrief(analysis).sections.find((s) => s.id === 'original')?.text;
    const unmasked = composeBrief(analysis, { unmask: true }).sections.find(
      (s) => s.id === 'original',
    )?.text;
    expect(masked).toContain('[PHONE_1]');
    expect(unmasked).toContain('9876543210');
  });
});

describe('client version', () => {
  const withNotes = () => {
    const base = sample('bakery-hinglish');
    const point = base.points.find((p) => p.status === 'confirmed')!;
    return deriveAll({
      ...base,
      notes: 'Private: quote at least 40k.',
      points: [
        ...base.points,
        keepAsAssumption({ ...point, id: 'p-mine' }, 'Budget ₹40,000', 'My guess'),
        {
          ...point,
          id: 'p-later',
          kind: 'deliverable' as const,
          statement: 'The client might want an app later.',
          quotes: [{ text: 'app later', span: { start: 0, end: 9 }, match: 'exact' as const }],
        },
      ],
    });
  };

  it('leaves out everything that is the freelancer’s own working', () => {
    const text = toPlainText(composeClientBrief(withNotes()));
    expect(text).not.toMatch(
      /ready to quote|readiness|\d+ of \d+|assumption|40k|₹40,000|My guess|MY NOTES/i,
    );
    expect(text).toContain('BEFORE I CAN QUOTE');
    expect(text).toContain('NEXT STEP');
  });

  it('lists each open topic once, with its question and what to send', () => {
    const doc = composeClientBrief(withNotes());
    const open = doc.sections.find((s) => s.id === 'open')!.items!;
    const asked = open.filter((item) => item.question);
    expect(asked.length).toBe(withNotes().questions.filter((q) => q.visible).length);
    const topics = open.map((item) => item.text);
    expect(new Set(topics).size).toBe(topics.length);
    // A material appears once, under its topic or in "What to send", never both.
    const sends = doc.sections
      .flatMap((s) => s.items ?? [])
      .flatMap((i) => i.send?.split(', ') ?? []);
    const listed = doc.sections.find((s) => s.id === 'materials')?.items?.map((i) => i.text) ?? [];
    expect(sends.filter((label) => listed.includes(label))).toEqual([]);
  });

  it('puts "maybe later" work under Later, not in the agreed scope', () => {
    const doc = composeClientBrief(withNotes());
    const scope = doc.sections.find((s) => s.id === 'scope')!.items!;
    expect(scope.find((i) => i.tag === 'Later')?.text).toBe('App');
    expect(scope.filter((i) => i.tag === 'Confirmed').map((i) => i.text)).not.toContain('App');
    // A "maybe" filed under any kind still shows under Later, never disappears.
    const other = withNotes();
    other.points = other.points.map((p) =>
      p.id === 'p-later' ? { ...p, kind: 'other' as const } : p,
    );
    const later = composeClientBrief(other).sections.find((s) => s.id === 'scope')!.items!;
    expect(later.some((i) => i.tag === 'Later')).toBe(true);
  });

  it('speaks to the client, and never asks a sign-off question twice', () => {
    const doc = composeClientBrief(withNotes());
    const text = toPlainText(doc);
    expect(text).not.toMatch(/the client/i);
    const asked = doc.sections.find((s) => s.id === 'open')!.items!.map((i) => i.text);
    const signoff = doc.sections.find((s) => s.id === 'signoff')!.items!.map((i) => i.text);
    if (asked.includes('Approval')) expect(signoff).not.toContain('Who approves the work');
    expect(signoff).toContain('Done when');
  });

  it('uses the user’s own closing message when they wrote one', () => {
    const doc = composeClientBrief({ ...withNotes(), nextStep: 'Call me on Monday.' });
    expect(doc.sections.find((s) => s.id === 'nextStep')!.text).toBe('Call me on Monday.');
  });

  it('marks the full analysis as internal', () => {
    expect(composeBrief(withNotes()).audience).toBe('internal');
    expect(composeClientBrief(withNotes()).audience).toBe('client');
  });
});

describe('deliverable labels', () => {
  it('turns statements into short labels and keeps other shapes as they are', () => {
    expect(deliverableLabel('The website needs online booking.')).toBe('Online booking');
    expect(deliverableLabel('A website')).toBe('Website');
    expect(deliverableLabel('Create an app for tuition classes.')).toBe('App for tuition classes');
    expect(deliverableLabel('Parents can view attendance and fees.')).toBe(
      'Parents can view attendance and fees',
    );
    expect(deliverableLabel('Pages: Home, About, Contact')).toBe('Pages: Home, About, Contact');
  });

  it('spots possibilities but not the month of May', () => {
    expect(isHedged('The client might want an app later.')).toBe(true);
    expect(isHedged('A website', 'maybe a website')).toBe(true);
    expect(isHedged('Launch by May 15')).toBe(false);
  });
});

describe('text exports', () => {
  const profile = { name: 'Riya Sharma', role: 'Freelance web developer' };

  it('plain text: snapshot for the problem statement example', () => {
    expect(toPlainText(composeBrief(sample('modern-website'), { profile }))).toMatchSnapshot();
  });

  it('plain text: snapshot for the WhatsApp chat sample', () => {
    expect(
      toPlainText(composeBrief(sample('chat-sweet-shop'), { unmask: true })),
    ).toMatchSnapshot();
  });

  it('every format keeps the questions and the "To be confirmed" tags', () => {
    const doc = composeBrief(sample('modern-website'));
    for (const text of [toPlainText(doc), toWhatsApp(doc), toMarkdown(doc)]) {
      expect(text).toContain('By what date do you need it live?');
      expect(text).toContain('To be confirmed');
      expect(text).toContain('Prepared with BriefReady');
    }
    expect(toMarkdown(doc)).toContain('- [ ] Design preview for approval **To be confirmed**');
    expect(toWhatsApp(doc)).toContain('*Questions for the client*');
  });

  it('keeps WhatsApp text under 4,000 characters by shortening the original request first', () => {
    const long = `Need a website for my shop. ${'We sell sweets, namkeen and gift boxes for every festival. '.repeat(120)}`;
    const text = toWhatsApp(composeBrief(rulesPipeline(prepareTextInput(long))));
    expect(text.length).toBeLessThanOrEqual(4000);
    expect(text).toContain('(full brief attached)');
    expect(text).toContain('*Questions for the client*');
  });
});

describe('edit guard', () => {
  const analysis = sample('modern-website');
  const website = analysis.points.find((p) => p.status === 'confirmed')!;

  it('flags a number that is not in the client’s words', () => {
    const check = checkEdit(website, 'A website for ₹20,000');
    expect(check.ok).toBe(false);
    expect(check.problems).toEqual([{ kind: 'number', token: '₹20,000' }]);
  });

  it('flags a name or platform that is not in the client’s words', () => {
    expect(checkEdit(website, 'A WordPress website').problems).toEqual([
      { kind: 'name', token: 'WordPress' },
    ]);
  });

  it('allows a rephrase', () => {
    expect(checkEdit(website, 'Build a website')).toEqual({ ok: true, problems: [] });
  });

  it('keeps an unsupported edit as a labelled assumption that does not raise readiness', () => {
    const assumption = keepAsAssumption(website, 'A website for ₹20,000');
    expect(assumption).toMatchObject({
      status: 'assumption',
      grounding: 'unsupported',
      edited: true,
    });
    expect(assumption.originalStatement).toBe('A website');
    const again = deriveAll({
      ...analysis,
      points: analysis.points.map((p) => (p.id === website.id ? assumption : p)),
    });
    expect(again.readiness.score).toBeLessThanOrEqual(analysis.readiness.score!);
  });
});

describe('reply check', () => {
  const analysis = sample('modern-website');

  it('flags a promise the brief does not back', () => {
    const result = checkReply('Sure, I can have it done in 2 weeks.', analysis);
    expect(result.unbackedPromises[0]?.message).toBe(
      'You mention in 2 weeks, but no deadline is confirmed yet.',
    );
  });

  it('counts the key questions the reply asks, and vague words in it', () => {
    const result = checkReply(
      'Happy to help! Which pages do you need, and what budget range do you have in mind? I will make it modern.',
      analysis,
    );
    const asked = result.asked.filter((a) => a.asked).map((a) => a.questionId);
    expect(asked).toEqual(expect.arrayContaining(['q-missing-pages', 'q-missing-budget']));
    expect(result.vagueWords.map((w) => w.term)).toContain('modern');
    expect(result.summary).toMatch(
      /^Asks \d of 7 key questions · \d vague words? · \d promises? not backed by the brief$/,
    );
  });

  it('flags an amount that differs from the confirmed budget', () => {
    const candle = sample('candle-store');
    const result = checkReply('I can do it for ₹40,000.', candle);
    expect(result.unbackedPromises[0]?.message).toBe(
      'You mention ₹40,000, but the confirmed budget is 25k.',
    );
    expect(checkReply('I can do it for 25k.', candle).unbackedPromises).toEqual([]);
  });
});

describe('composeImprovedRequest (client mode)', () => {
  it('adds only the client’s own answers, under "More details"', () => {
    const text = composeImprovedRequest('I want a website for my yoga classes.', [
      { slotId: 'deadline', text: 'By what date do you need it live?', answer: 'Within a month' },
      { slotId: 'budget', text: 'What budget range do you have in mind?', answer: '' },
      { slotId: 'pages', text: 'Which pages do you need?', answer: ' Home and Timings ' },
    ]);
    expect(text).toBe(
      'I want a website for my yoga classes.\n\nMore details:\n- Deadline: Within a month\n- Pages: Home and Timings',
    );
  });
  it('returns the original untouched when nothing was answered', () => {
    expect(composeImprovedRequest('Need a logo', [])).toBe('Need a logo');
  });
});
