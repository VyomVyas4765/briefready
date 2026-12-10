import { describe, expect, it } from 'vitest';
import {
  acceptChanges,
  AnalysisSchema,
  changeRequestReply,
  extractNumbers,
  prepareTextInput,
  rulesPipeline,
  scopeDiff,
  snapshotScope,
} from '../src';

const at = new Date('2026-12-10T10:00:00Z');
// A follow-up message is checked as a request even when it's short ("Add a blog please").
const brief = (text: string) =>
  rulesPipeline(prepareTextInput(text), { id: 'scope', now: at, forceRequest: true });
const original = brief(
  'Need a website for my salon with 5 pages: home, services, gallery, about and contact. Online booking form. Budget 25k. Deadline 15 January.',
);
const v1 = snapshotScope(original, { at, label: 'Agreed scope' });

describe('scope-creep guard', () => {
  it('snapshots what was agreed: the confirmed points', () => {
    expect(v1.items.length).toBeGreaterThan(3);
    expect(v1.items.map((i) => i.slotId)).toEqual(expect.arrayContaining(['budget', 'deadline']));
    expect(v1.items.every((i) => i.source === 'request')).toBe(true);
  });

  it('sorts a new message into new, changed and already agreed', () => {
    const message = brief(
      'Hi! Can we also add a blog and an online store with payments? And the budget can go to 30k, but we need it by 1 March. The booking form is still needed.',
    );
    const diff = scopeDiff(v1, message);
    const say = (list: typeof diff.added) => list.map((i) => i.quote.toLowerCase()).join(' | ');
    expect(say(diff.added)).toMatch(/blog|store|payments/);
    expect(diff.changed.map((i) => i.what).sort()).toEqual(['budget', 'deadline']);
    expect(diff.changed.find((i) => i.what === 'budget')?.was?.statement).toMatch(/25k/);
    expect(say(diff.agreed)).toMatch(/booking/);
  });

  it('tells a new feature from an agreed one by its own words, not shared ones like "online"', () => {
    const diff = scopeDiff(
      v1,
      brief(
        'Can we also add an online shop for hair products? The online booking form is still the main thing.',
      ),
    );
    expect(diff.added.map((i) => i.quote).join(' ')).toMatch(/shop/);
    expect(diff.added.map((i) => i.quote).join(' ')).not.toMatch(/booking form is still/);
    expect(diff.agreed.map((i) => i.quote).join(' ')).toMatch(/booking/);
  });

  it('reads a list of pages as scope, not as a count', () => {
    const yoga = snapshotScope(
      brief('Need a simple website with class timings and online booking. Budget around 20k.'),
      { at, label: 'Agreed scope' },
    );
    const diff = scopeDiff(
      yoga,
      brief('Class timings and booking are still the main thing. And a blog.'),
    );
    expect(diff.agreed.map((i) => i.quote).join(' ')).toMatch(/Class timings and booking/);
    expect(diff.added.map((i) => i.quote).join(' ')).toMatch(/blog/);
  });

  it('finds nothing to change when the message repeats the agreement', () => {
    const diff = scopeDiff(v1, brief('Just confirming: budget 25k and deadline 15 January.'));
    expect(diff.added).toEqual([]);
    expect(diff.changed).toEqual([]);
    expect(diff.agreed.length).toBeGreaterThan(0);
  });

  it('drafts a polite reply that only quotes the client: no prices or dates of its own', () => {
    const text = 'Can we also add a blog? Budget can go to 30k but we need it by 1 March please.';
    const diff = scopeDiff(v1, brief(text));
    const reply = changeRequestReply(diff, { agreedOn: '10 Dec 2026', name: 'Vyom' });
    expect(reply).toMatch(/^Thanks for the message!/);
    expect(reply).toContain('updated quote and timeline');
    expect(reply.endsWith('Vyom')).toBe(true);
    // Every number in the reply comes from the client's message or the agreed date.
    const allowed = new Set(extractNumbers(`${text} 10 Dec 2026`));
    for (const n of extractNumbers(reply)) expect(allowed).toContain(n);
    expect(reply).not.toMatch(/₹|rs\.?\s?\d/i);
    expect(changeRequestReply({ added: [], changed: [], agreed: [] }, { agreedOn: 'x' })).toMatch(
      /already part of what we agreed/,
    );
  });

  it('accepts the changes as the next version, a changed value replacing the old one', () => {
    const diff = scopeDiff(v1, brief('Add a blog please. Budget can go to 30k.'));
    const v2 = acceptChanges(v1, diff, {
      at: new Date('2026-12-12T10:00:00Z'),
      label: 'Added from a message',
    });
    expect(v2.items.filter((i) => i.slotId === 'budget').map((i) => i.statement)).toEqual([
      expect.stringMatching(/30k/),
    ]);
    expect(
      v2.items.some((i) => i.source === 'message' && /blog/i.test(`${i.statement} ${i.quote}`)),
    ).toBe(true);
    // The history is part of a valid brief.
    expect(AnalysisSchema.safeParse({ ...original, scopeVersions: [v1, v2] }).success).toBe(true);
    // The next message is checked against v2.
    expect(scopeDiff(v2, brief('Budget 30k is fine.')).changed).toEqual([]);
  });
});
