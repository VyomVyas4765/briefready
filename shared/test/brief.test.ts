import { describe, expect, it } from 'vitest';
import {
  checkEdit,
  checkReply,
  composeBrief,
  composeImprovedRequest,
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
    ]);
  });

  it('builds the summary only from confirmed facts and counts', () => {
    const doc = composeBrief(sample('modern-website'));
    expect(doc.sections[0]?.text).toBe(
      "The client wants a website. 1 detail is confirmed, 2 need clarifying and 12 decisions are still open. It isn't ready to quote yet.",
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
