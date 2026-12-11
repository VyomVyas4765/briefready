/**
 * The 90-second tour: its made-up client answers and scope-creep message really work on the example it uses,
 * where its card goes, how it moves (buttons, keys, Esc), and how the app's dialogs behave while it runs.
 */
import type { Analysis } from '@briefready/shared';
import {
  applyReplies,
  prepareTextInput,
  rulesPipeline,
  scopeDiff,
  snapshotScope,
  toReplies,
  unmask,
} from '@briefready/shared';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from '../src/components/ui/Dialog';
import type * as DB from '../src/db/db';
import { simulateAnswers, useLinkAnswers } from '../src/lib/replies';
import { useTour } from '../src/lib/tour';
import type { Beat } from '../src/tour/beats';
import { simulatedLink, TOUR_MESSAGE, TOUR_SAMPLE } from '../src/tour/beats';
import { placeCard, TourLayer, visibleRect } from '../src/tour/TourLayer';

// The tour moves between screens with the app's router; here nothing needs to move.
vi.mock('../src/routes', () => ({
  router: { navigate: vi.fn(), state: { navigation: { state: 'idle' } } },
}));
// No IndexedDB in these tests: this device has made no share links.
vi.mock('../src/db/db', async (original) => ({
  ...(await original<typeof DB>()),
  activeShares: vi.fn(async () => []),
}));

const sample = JSON.parse(
  readFileSync(resolve(__dirname, `../public/samples/${TOUR_SAMPLE}.json`), 'utf8'),
) as Analysis;

afterEach(() => useTour.setState({ on: false }));

describe('the example the tour walks through', () => {
  it('has a phrase the four readers split on (the Gap Simulator step)', () => {
    const split = sample.points.filter(
      (p) =>
        p.status === 'unclear' &&
        (p.ambiguity?.readings.filter((r) => r.count > 0).length ?? 0) > 1,
    );
    expect(split.length).toBeGreaterThan(0);
  });

  it('takes every simulated answer, and readiness goes up a band', () => {
    const link = simulatedLink(sample, Date.parse('2026-12-11T10:00:00Z'));
    expect(link.answers.answers).toHaveLength(4);
    expect(link.answers.answers.at(-1)!.at < '2026-12-11T10:00:00.000Z').toBe(true);
    const { analysis, changes } = applyReplies(
      sample,
      toReplies(link.shareId, link.answers.answers),
    );
    expect(changes).toHaveLength(4);
    expect(sample.readiness).toMatchObject({ score: 27, band: 'not_ready' });
    expect(analysis.readiness.score).toBeGreaterThan(sample.readiness.score! + 15);
    expect(analysis.readiness.band).not.toBe('not_ready');
  });

  it("finds one new ask and one changed deadline in the client's later message", () => {
    const link = simulatedLink(sample);
    const answered = applyReplies(sample, toReplies(link.shareId, link.answers.answers)).analysis;
    const version = snapshotScope(answered, {
      at: new Date(),
      label: 'Agreed scope',
      u: (s) => unmask(s, answered.input.maskMap),
    });
    const input = prepareTextInput(TOUR_MESSAGE);
    const quick = rulesPipeline(input, {
      id: 'scope-check',
      mode: 'freelancer',
      forceRequest: true,
    });
    const diff = scopeDiff(version, quick, (s) => unmask(s, input.maskMap));
    expect(diff.added.map((d) => d.quote).join(' ')).toMatch(/diet plan/);
    expect(diff.changed.map((d) => d.slotId)).toEqual(['deadline']);
  });
});

describe('simulated answers', () => {
  it("show up with a brief's link answers, only for that brief, until they're removed", async () => {
    const { result } = renderHook(({ id }) => useLinkAnswers(id), {
      initialProps: { id: 'b-tour' },
    });
    expect(result.current).toEqual([]);
    const link = simulatedLink(sample);
    act(() => simulateAnswers('b-tour', link));
    expect(result.current).toEqual([link]);
    act(() => simulateAnswers('b-other', null));
    expect(result.current).toEqual([link]);
    act(() => simulateAnswers('b-tour', null));
    await waitFor(() => expect(result.current).toEqual([]));
  });
});

describe('where the card goes', () => {
  const size = { w: 320, h: 240 };
  const rect = (top: number, left: number, bottom: number, right: number) => ({
    top,
    left,
    bottom,
    right,
  });

  it('on a phone, docks to the bottom, or the top when the bottom would cover the element', () => {
    const phone = { vw: 412, vh: 839 };
    expect(placeCard({ ...phone, rect: rect(100, 10, 300, 400) }, size)).toMatchObject({
      left: 12,
    });
    expect(placeCard({ ...phone, rect: rect(100, 10, 300, 400) }, size)).toHaveProperty('bottom');
    expect(placeCard({ ...phone, rect: rect(500, 10, 700, 400) }, size)).toHaveProperty('top');
    expect(placeCard({ ...phone, rect: null }, size)).toHaveProperty('bottom');
  });

  it('elsewhere, below, above, beside or in the corner, never off the screen', () => {
    const desk = { vw: 1280, vh: 800 };
    expect(placeCard({ ...desk, rect: rect(100, 500, 200, 700) }, size)).toEqual({
      left: 440,
      top: 214,
    });
    expect(placeCard({ ...desk, rect: rect(500, 500, 700, 700) }, size)).toEqual({
      left: 440,
      top: 246,
    });
    expect(placeCard({ ...desk, rect: rect(100, 100, 780, 700) }, size)).toEqual({
      left: 714,
      top: 320,
    });
    expect(placeCard({ ...desk, rect: rect(100, 600, 780, 1270) }, size)).toEqual({
      left: 266,
      top: 320,
    });
    expect(placeCard({ ...desk, rect: rect(20, 200, 780, 1100) }, size)).toEqual({
      left: 948,
      top: 548,
    });
    expect(placeCard({ ...desk, rect: null }, size)).toEqual({ left: 480, top: 280 });
  });

  it('highlights only the part of an element on screen', () => {
    const el = document.createElement('div');
    document.body.append(el);
    el.getBoundingClientRect = () => new DOMRect(-50, 700, 400, 300);
    expect(visibleRect(el, 1280, 800)).toEqual({ top: 694, left: 4, right: 356, bottom: 796 });
    el.getBoundingClientRect = () => new DOMRect(10, 900, 400, 300);
    expect(visibleRect(el, 1280, 800)).toBeNull();
    el.remove();
    expect(visibleRect(el, 1280, 800)).toBeNull();
  });
});

describe('the tour card', () => {
  const target = document.createElement('div');
  /** The card for a step, once that step's screen is ready (keys and buttons wait for that). */
  const ready = async (name: string) => {
    const card = await screen.findByRole('dialog', { name });
    await waitFor(() => expect(card).toHaveAttribute('aria-busy', 'false'));
    return card;
  };
  const beats = (enter?: Beat['enter']): Beat[] => [
    { id: 'piles', chapter: 1, enter: enter ?? (async () => ({ target })) },
    { id: 'review', chapter: 5, next: 'apply', enter: async () => ({ target: null }) },
    {
      id: 'readings',
      chapter: 3,
      enter: async () => ({ target, values: { phrase: 'something like X', split: '2–2' } }),
    },
    { id: 'end', chapter: 0, enter: async () => ({ target: null }) },
  ];

  it('moves with its buttons and the arrow keys, and finishes on Home', async () => {
    const user = userEvent.setup();
    const onEnd = vi.fn();
    render(<TourLayer beats={beats()} onEnd={onEnd} />);
    const card = await ready('Three piles, sorted for you');
    expect(card).toHaveAttribute('aria-modal', 'true');
    expect(card).toHaveTextContent('Step 1 of 8');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus());

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await ready('See what each answer changes')).toHaveTextContent('Step 5 of 8');
    await user.click(screen.getByRole('button', { name: 'Apply all' }));
    expect(await ready('Four readers, two meanings')).toHaveTextContent(
      'On “something like X” they split 2–2.',
    );
    await user.keyboard('{ArrowLeft}');
    await ready('See what each answer changes');
    await user.keyboard('{ArrowRight}');
    await ready('Four readers, two meanings');
    await user.keyboard('{ArrowRight}');
    await ready("That's BriefReady");
    // The last card doesn't move on by itself.
    await user.keyboard('{ArrowRight}');
    expect(onEnd).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Try it with your own request' }));
    expect(onEnd).toHaveBeenCalledWith('start');
  });

  it('keeps keys from the page underneath, keeps Tab in the card, and leaves on Esc', async () => {
    const user = userEvent.setup();
    const onEnd = vi.fn();
    const pageKeys = vi.fn();
    window.addEventListener('keydown', pageKeys);
    render(
      <>
        <button type="button">On the page</button>
        <TourLayer beats={beats()} onEnd={onEnd} />
      </>,
    );
    await ready('Three piles, sorted for you');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus());
    await user.tab();
    await user.tab();
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    await user.keyboard('1');
    screen.getByRole('button', { name: 'On the page' }).focus();
    await user.keyboard('2');
    expect(pageKeys).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onEnd).toHaveBeenCalledWith();
    window.removeEventListener('keydown', pageKeys);
  });

  it("says so when its example can't load, with only Close", async () => {
    const user = userEvent.setup();
    const onEnd = vi.fn();
    render(
      <TourLayer
        beats={beats(async () => {
          throw new Error('offline');
        })}
        onEnd={onEnd}
      />,
    );
    expect(
      await screen.findByRole('dialog', { name: "The tour couldn't start" }),
    ).toHaveTextContent("Its example didn't load.");
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onEnd).toHaveBeenCalled();
  });
});

describe('dialogs while the tour runs', () => {
  it("open without trapping focus, and using the tour's card doesn't close them", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    useTour.setState({ on: true });
    render(
      <>
        <button type="button">Outside</button>
        <Dialog open onOpenChange={onOpenChange} title="Answers">
          <p>Inside</p>
        </Dialog>
      </>,
    );
    const outside = screen.getByRole('button', { name: 'Outside' });
    expect(outside.closest('[aria-hidden="true"]')).toBeNull();
    await user.click(outside);
    expect(outside).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Answers' })).toBeInTheDocument();
  });
});
