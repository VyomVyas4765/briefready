import type { Analysis, Question } from '@briefready/shared';
import { ENGINE, prepareTextInput, rulesPipeline } from '@briefready/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { pinAtEndOfVisible, useBriefStore } from '../src/state/briefStore';

const REQUEST =
  'Hi, we run a small yoga studio in Pune. Need a simple website with class timings and online booking, ' +
  'something like Cult.fit but calmer. Want it live before Diwali. Budget around 20k.';

const store = () => useBriefStore.getState();
const current = () => store().analysis!;
const visibleQuestions = () =>
  current()
    .questions.filter((q) => q.visible)
    .sort((a, b) => a.rank - b.rank);

beforeEach(() => {
  const analysis: Analysis = rulesPipeline(prepareTextInput(REQUEST), {
    id: 'a-store',
    mode: 'freelancer',
  });
  store().show(analysis);
});

describe('questions', () => {
  it('keeps every question you add in the top 7, in the order you added them', () => {
    expect(current().questions.length).toBeGreaterThan(ENGINE.MAX_VISIBLE_QUESTIONS);
    store().addQuestion('Do you already have a logo?');
    store().addQuestion('Who hosts the site today?');
    const visible = visibleQuestions();
    expect(visible).toHaveLength(ENGINE.MAX_VISIBLE_QUESTIONS);
    expect(visible.slice(-2).map((q) => q.text)).toEqual([
      'Do you already have a logo?',
      'Who hosts the site today?',
    ]);
  });

  it('brings a hidden question into the top 7 without pushing out one you added', () => {
    store().addQuestion('Do you already have a logo?');
    const hidden = current().questions.find((q) => !q.visible)!;
    store().showQuestion(hidden.id);
    const texts = visibleQuestions().map((q) => q.text);
    expect(texts).toContain('Do you already have a logo?');
    expect(texts.at(-1)).toBe(hidden.text);
  });

  it('deletes a question with undo, and the deleted one never comes back on its own', () => {
    const first = visibleQuestions()[0]!;
    const undo = store().deleteQuestion(first.id);
    expect(current().questions.some((q) => q.id === first.id)).toBe(false);
    store().setNotes('a later edit re-derives everything');
    expect(current().questions.some((q) => q.id === first.id)).toBe(false);
    undo();
    expect(visibleQuestions()[0]!.id).toBe(first.id);
  });

  it('moves a question and keeps it there', () => {
    const [a, b] = visibleQuestions();
    store().moveQuestion(b!.id, -1);
    store().setNotes('re-derive');
    expect(
      visibleQuestions()
        .slice(0, 2)
        .map((q) => q.id),
    ).toEqual([b!.id, a!.id]);
  });
});

describe('points and Missing', () => {
  it('refuses an edit that adds an amount the client never gave, until you keep it as an assumption', () => {
    const point = current().points.find((p) => p.status === 'confirmed')!;
    const problems = store().editStatement(point.id, `${point.statement}, budget ₹50,000`);
    expect(problems.length).toBeGreaterThan(0);
    expect(current().points.find((p) => p.id === point.id)!.statement).toBe(point.statement);

    store().keepAsAssumption(point.id, `${point.statement}, budget ₹50,000`);
    const kept = current().points.find((p) => p.id === point.id)!;
    expect(kept.status).toBe('assumption');
    expect(kept.statement).toContain('₹50,000');
  });

  it('records an answer you add as your assumption for that decision', () => {
    const missing = current().missing[0]!;
    store().addAnswer(missing, 'Home, Classes and Contact', 'Agreed on call');
    const added = current().points.find(
      (p) => p.status === 'assumption' && p.slotId === missing.slotId,
    );
    expect(added?.statement).toBe('Home, Classes and Contact');
  });

  it('marks a decision as not needed, with undo', () => {
    const missing = current().missing[0]!;
    const undo = store().dismissSlot(missing.slotId);
    expect(current().missing.some((m) => m.slotId === missing.slotId)).toBe(false);
    undo();
    expect(current().missing.some((m) => m.slotId === missing.slotId)).toBe(true);
  });

  it('deletes a point with undo', () => {
    const point = current().points[0]!;
    const undo = store().deletePoint(point.id);
    expect(current().points.some((p) => p.id === point.id)).toBe(false);
    undo();
    expect(current().points.some((p) => p.id === point.id)).toBe(true);
  });
});

describe('words picked in the original request', () => {
  const spanOf = (words: string) => {
    const start = current().input.masked.indexOf(words);
    return { start, end: start + words.length };
  };

  it('adds a confirmed point quoting exactly the selected words', () => {
    const before = current().points.length;
    const id = store().addPointFromWords(
      { span: spanOf('class timings') },
      'confirmed',
      'Show class timings',
    );
    const point = current().points.find((p) => p.id === id)!;
    expect(current().points).toHaveLength(before + 1);
    expect(point).toMatchObject({ status: 'confirmed', grounding: 'verified', origin: 'user' });
    expect(point.quotes[0]).toMatchObject({ text: 'class timings', match: 'exact' });
  });

  it('marks selected words as unclear', () => {
    const id = store().addPointFromWords({ span: spanOf('calmer') }, 'unclear', 'Could mean a lot');
    expect(current().points.find((p) => p.id === id)?.status).toBe('unclear');
  });

  it('re-grounds an edit on words that support it, and refuses words that do not', () => {
    const point = current().points.find(
      (p) => p.status === 'confirmed' && !/20k/i.test(p.quotes.map((q) => q.text).join(' ')),
    )!;
    const edit = `${point.statement}, budget 20k`;
    expect(store().editStatement(point.id, edit).length).toBeGreaterThan(0);

    // Words without the amount: still refused, nothing changes.
    expect(
      store().requote(point.id, { span: spanOf('class timings') }, edit).length,
    ).toBeGreaterThan(0);
    expect(current().points.find((p) => p.id === point.id)!.statement).toBe(point.statement);

    // Words with it: the edit stands, confirmed by the new quote.
    expect(store().requote(point.id, { span: spanOf('Budget around 20k') }, edit)).toEqual([]);
    const updated = current().points.find((p) => p.id === point.id)!;
    expect(updated).toMatchObject({ statement: edit, status: 'confirmed', grounding: 'verified' });
    expect(updated.quotes.map((q) => q.text)).toEqual(['Budget around 20k']);
  });
});

describe('checklist', () => {
  it('keeps your items, wording, order and ticks through later edits', () => {
    const [first] = current().checklist;
    store().addChecklist('Hosting and domain setup');
    const added = current().checklist.at(-1)!;
    store().editChecklist(first!.id, 'Five-page website');
    store().toggleChecklist(first!.id, true);
    store().moveChecklist(added.id, -1);
    store().setNotes('re-derive');

    const list = current().checklist;
    expect(list.find((c) => c.id === first!.id)).toMatchObject({
      label: 'Five-page website',
      done: true,
    });
    expect(list.at(-2)!.label).toBe('Hosting and domain setup');
  });

  it('deletes an item with undo', () => {
    const item = current().checklist[0]!;
    const undo = store().deleteChecklist(item.id);
    store().setNotes('re-derive');
    expect(current().checklist.some((c) => c.id === item.id)).toBe(false);
    undo();
    expect(current().checklist.some((c) => c.id === item.id)).toBe(true);
  });
});

describe('pinAtEndOfVisible', () => {
  const q = (id: string, rank: number, extra: Partial<Question> = {}): Question => ({
    id,
    text: id,
    options: [],
    allowOther: true,
    source: { type: 'missing', refId: id },
    slotId: id,
    impact: 1,
    rank,
    visible: rank <= ENGINE.MAX_VISIBLE_QUESTIONS,
    ...extra,
  });

  it('appends when there is room', () => {
    const list = [q('a', 1), q('b', 2)];
    const next = pinAtEndOfVisible(list, q('new', 0, { source: { type: 'user', refId: 'user' } }));
    expect(next.find((x) => x.id === 'new')).toMatchObject({
      rank: 3,
      visible: true,
      edited: true,
    });
  });

  it('makes room by dropping the lowest generated question, never a pinned one', () => {
    const list = Array.from({ length: 7 }, (_, i) =>
      q(`g${i + 1}`, i + 1, i === 6 ? { edited: true } : {}),
    );
    const next = pinAtEndOfVisible(list, q('new', 0));
    expect(next.find((x) => x.id === 'new')!.rank).toBe(7);
    // g7 is pinned (edited), so g6 made room; g7 moved up to keep its place in the top 7.
    expect(next.find((x) => x.id === 'g7')!.rank).toBe(6);
  });
});
