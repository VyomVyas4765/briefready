import { describe, expect, it } from 'vitest';
import {
  AnalysisSchema,
  applyReplies,
  composeBrief,
  composeClientBrief,
  extractNumbers,
  isUndecided,
  prepareTextInput,
  rulesPipeline,
  toReplies,
  undoChange,
  type Analysis,
  type Question,
  type Reply,
} from '../src';

const asOf = new Date('2026-12-09T10:00:00Z');
const at = '2026-12-10T10:00:00.000Z';
const run = (text: string) => rulesPipeline(prepareTextInput(text), { now: asOf, id: 'replies' });

const BAKERY =
  'Need a modern website for my bakery, like Swiggy. We need a 5 page website. Actually, a single page for now. Can we launch before Navratri?';

/** An answer as it arrives from the shared page: the option at `choice`, or the client's own words. */
const reply = (
  analysis: Analysis,
  questionId: string,
  answer: number | string,
  when = at,
): Reply => {
  const q = analysis.questions.find((x) => x.id === questionId);
  return {
    id: `link-${questionId}-${when}`,
    questionId,
    question: q?.text ?? 'Do you have a domain?',
    text: typeof answer === 'number' ? q!.options[answer]! : answer,
    ...(typeof answer === 'number' ? { choice: answer } : {}),
    at: when,
  };
};

const apply = (analysis: Analysis, ...replies: Reply[]) =>
  applyReplies(analysis, replies, { now: new Date(at) });

const slotPoints = (analysis: Analysis, slotId: string) =>
  analysis.points.filter((p) => p.slotId === slotId);

describe('client answers', () => {
  const bakery = run(BAKERY);

  it('confirms an unclear point in the client’s own word, quoting the answer first', () => {
    const { analysis, changes } = apply(bakery, reply(bakery, 'q-unclear-visual_style', 0));
    const [point] = slotPoints(analysis, 'visual_style');
    expect(point).toMatchObject({
      status: 'confirmed',
      origin: 'client',
      statement: 'Modern: a clean, minimal look',
    });
    expect(point!.ambiguity).toBeUndefined();
    expect(point!.quotes[0]).toMatchObject({
      text: 'A clean, minimal look',
      replyId: expect.any(String),
    });
    expect(point!.quotes[1]?.text).toBe('modern');
    expect(changes[0]?.summary).toBe('Confirmed: Modern: a clean, minimal look');
    expect(analysis.questions.some((q) => q.id === 'q-unclear-visual_style')).toBe(false);
    expect(analysis.readiness.score!).toBeGreaterThan(bakery.readiness.score!);
  });

  it('dates a festival deadline from the option picked, and keeps "a different date" open', () => {
    const id = 'q-unclear-deadline';
    const deadline = (a: Analysis) => slotPoints(a, 'deadline')[0]!;
    expect(deadline(apply(bakery, reply(bakery, id, 0)).analysis).statement).toBe(
      'Live before 30 September 2027 (Navratri)',
    );
    expect(deadline(apply(bakery, reply(bakery, id, 1)).analysis).statement).toBe(
      'Live a week or two before 30 September 2027 (Navratri)',
    );
    expect(deadline(apply(bakery, reply(bakery, id, 2)).analysis).statement).toBe(
      'Live around 30 September 2027 (Navratri)',
    );
    const different = apply(bakery, reply(bakery, id, 3)).analysis;
    expect(deadline(different).status).toBe('unclear');
    expect(different.questions.some((q) => q.id === id)).toBe(true);
    const typed = apply(bakery, reply(bakery, id, 'By 15 August')).analysis;
    expect(deadline(typed)).toMatchObject({
      status: 'confirmed',
      statement: 'Deadline: By 15 August',
    });
  });

  it('says what the client likes about a reference', () => {
    const swiggy = run('Need an ordering app like Swiggy for my restaurant.');
    const like = swiggy.questions.find((q) => q.source.type === 'like')!;
    const { analysis } = apply(swiggy, reply(swiggy, like.id, 2));
    expect(analysis.points.find((p) => p.id === like.source.refId)?.statement).toBe(
      'Like Swiggy: how it works, step by step',
    );
  });

  it('adds a missing decision as a new Confirmed point in its slot', () => {
    const { analysis, changes } = apply(bakery, reply(bakery, 'q-missing-budget', 1));
    const [budget] = slotPoints(analysis, 'budget');
    expect(budget).toMatchObject({
      status: 'confirmed',
      kind: 'budget',
      origin: 'client',
      statement: 'Budget: ₹10,000–25,000',
    });
    expect(changes[0]).toMatchObject({
      summary: 'Added: Budget: ₹10,000–25,000',
      added: [budget!.id],
    });
    expect(analysis.missing.some((m) => m.slotId === 'budget')).toBe(false);
  });

  it('settles two different answers: the chosen one stays, the other goes', () => {
    const id = 'q-contradiction-pages';
    expect(slotPoints(bakery, 'pages').map((p) => p.status)).toEqual(['unclear', 'unclear']);
    const single = apply(bakery, reply(bakery, id, 1));
    expect(slotPoints(single.analysis, 'pages')).toMatchObject([
      { status: 'confirmed', statement: 'Single page', origin: 'client' },
    ]);
    expect(single.analysis.aids.contradictions).toEqual([]);
    expect(single.changes[0]?.summary).toBe('Settled: Single page (“5 page” removed)');

    const five = apply(bakery, reply(bakery, id, 0)).analysis;
    expect(slotPoints(five, 'pages').map((p) => p.statement)).toEqual(['5 page']);

    const own = apply(bakery, reply(bakery, id, 'Three pages: home, menu and contact')).analysis;
    expect(slotPoints(own, 'pages')).toMatchObject([
      { status: 'confirmed', statement: 'Pages: Three pages: home, menu and contact' },
    ]);
    expect(own.aids.contradictions).toEqual([]);
  });

  it('keeps the topic open when the answer leaves it open', () => {
    expect(isUndecided('Not sure yet')).toBe(true);
    expect(isUndecided("Let's discuss")).toBe(true);
    expect(isUndecided('abhi pata nahi')).toBe(true);
    expect(isUndecided('Around 20k is fine')).toBe(false);
    const budget = apply(bakery, reply(bakery, 'q-missing-budget', 4));
    expect(slotPoints(budget.analysis, 'budget')).toMatchObject([
      { status: 'unclear', statement: 'Budget: Not sure yet' },
    ]);
    expect(budget.changes[0]?.summary).toBe('Noted, still open: Budget: Not sure yet');
    expect(budget.analysis.questions.some((q) => q.slotId === 'budget')).toBe(true);

    const style = apply(bakery, reply(bakery, 'q-unclear-visual_style', 'Not sure, you suggest'));
    const [point] = slotPoints(style.analysis, 'visual_style');
    expect(point).toMatchObject({
      status: 'unclear',
      statement: bakery.points.find((p) => p.slotId === 'visual_style')!.statement,
    });
    expect(point!.quotes[0]?.text).toBe('Not sure, you suggest');
  });

  it('answers the user’s own question, and an undo brings the question back', () => {
    const own: Question = {
      id: 'q-user-1',
      text: 'Do you have a domain?',
      options: [],
      allowOther: true,
      source: { type: 'user', refId: 'user' },
      slotId: 'other',
      impact: 0,
      rank: 1,
      visible: true,
      edited: true,
    };
    const withOwn = { ...bakery, questions: [own, ...bakery.questions] };
    const { analysis, changes } = apply(withOwn, reply(withOwn, 'q-user-1', 'Yes, bakery.in'));
    expect(analysis.points.at(-1)).toMatchObject({
      status: 'confirmed',
      slotId: 'other',
      statement: 'Do you have a domain? Yes, bakery.in',
    });
    expect(analysis.questions.some((q) => q.id === 'q-user-1')).toBe(false);
    const undone = undoChange(analysis, changes[0]!.id);
    expect(undone.questions.find((q) => q.id === 'q-user-1')?.rank).toBe(1);
  });

  it('keeps an answer to a question that has left the brief, in that topic', () => {
    const late = reply(bakery, 'q-missing-ad_budget', 'About 5k a month');
    const { analysis } = apply(bakery, { ...late, question: 'Monthly ad budget?' });
    expect(analysis.points.at(-1)).toMatchObject({
      slotId: 'ad_budget',
      status: 'confirmed',
      statement: expect.stringMatching(/: About 5k a month$/),
    });
  });

  it('applies an answer once, and a changed answer replaces the earlier one', () => {
    const first = reply(bakery, 'q-missing-budget', 1);
    const once = apply(bakery, first, first);
    expect(once.changes).toHaveLength(1);
    expect(apply(once.analysis, first).changes).toHaveLength(0);

    const changed = reply(bakery, 'q-missing-budget', 2, '2026-12-11T09:00:00.000Z');
    const replaced = apply(once.analysis, changed).analysis;
    expect(slotPoints(replaced, 'budget').map((p) => p.statement)).toEqual([
      'Budget: ₹25,000–50,000',
    ]);
    expect(replaced.changes).toHaveLength(1);
    expect(replaced.input.replies?.map((r) => r.id)).toEqual([changed.id]);
  });

  it('undoes every change exactly, newest first or one from the middle', () => {
    const visible = bakery.questions.filter((q) => q.visible);
    const all = apply(
      bakery,
      ...visible.map((q) => reply(bakery, q.id, Math.min(1, q.options.length - 1))),
    );
    expect(all.changes).toHaveLength(visible.length);
    let undone = all.analysis;
    for (const change of [...all.changes].reverse()) undone = undoChange(undone, change.id);
    expect(undone.points).toEqual(bakery.points);
    expect(undone.questions).toEqual(bakery.questions);
    expect(undone.aids.contradictions).toEqual(bakery.aids.contradictions);
    expect(undone.readiness).toEqual(bakery.readiness);
    expect(undone.input.replies).toEqual([]);
    expect(undone.changes).toEqual([]);

    const middle = all.changes.find((c) => c.questionId === 'q-missing-budget')!;
    const one = undoChange(all.analysis, middle.id);
    expect(slotPoints(one, 'budget')).toEqual([]);
    expect(one.changes).toHaveLength(all.changes.length - 1);
    expect(slotPoints(one, 'deadline')[0]?.status).toBe('confirmed');
  });

  it('never states a number the client didn’t give in the answer or the question they answered', () => {
    const visible = bakery.questions.filter((q) => q.visible);
    for (const choice of [0, 1, 2]) {
      const { analysis } = apply(
        bakery,
        ...visible.map((q) => reply(bakery, q.id, Math.min(choice, q.options.length - 1))),
      );
      for (const point of analysis.points.filter((p) => p.origin === 'client')) {
        const source = point.quotes.map((q) => q.text).join(' ');
        const asked = analysis.input.replies!.find(
          (r) => r.id === point.quotes[0]?.replyId,
        )!.question;
        const allowed = new Set(extractNumbers(`${source} ${asked}`));
        for (const n of extractNumbers(point.statement))
          expect(allowed, point.statement).toContain(n);
      }
      // Still a valid brief.
      expect(AnalysisSchema.safeParse(analysis).success).toBe(true);
    }
  });

  it('shows in both versions of the brief', () => {
    const { analysis } = apply(bakery, reply(bakery, 'q-unclear-deadline', 0));
    const internal = composeBrief(analysis);
    expect(
      internal.sections
        .find((s) => s.id === 'confirmed')!
        .items!.find((i) => /Navratri/.test(i.text)),
    ).toMatchObject({
      quote: 'Yes, before then',
      detail:
        'Their answer to “Navratri starts on 30 September 2027. Do you need it live before then?”',
    });
    const open = composeClientBrief(analysis).sections.find((s) => s.id === 'open')!.items!;
    expect(open.some((i) => i.id === 'q-unclear-deadline')).toBe(false);
    expect(open.find((i) => i.question)?.allowOther).toBe(true);
  });

  it('turns a link’s stored answers into replies with stable ids', () => {
    const answers = [
      { questionId: 'q-missing-budget', question: 'Budget?', text: '20k', at },
      { questionId: 'q-missing-goal', question: 'Goal?', text: 'Sell online', choice: 1, at },
    ];
    const replies = toReplies('abcdefghijkl', answers);
    expect(replies.map((r) => r.id)).toEqual(toReplies('abcdefghijkl', answers).map((r) => r.id));
    expect(new Set(replies.map((r) => r.id)).size).toBe(2);
    expect(replies[1]).toMatchObject({ choice: 1, text: 'Sell online' });
  });
});
