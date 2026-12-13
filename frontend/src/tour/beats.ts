/**
 * The 90-second tour, step by step. Each step gets the real screen ready (opens it, switches a tab, opens a
 * dialog) and says what to point at. Steps can be entered from either side (Next or Back), so each one sets up
 * everything it needs itself.
 */
import type { Analysis, ShareAnswer } from '@briefready/shared';
import { applyReplies, toReplies } from '@briefready/shared';
import i18next from 'i18next';
import { toast } from '../components/ui/Toaster';
import type { LinkAnswers } from '../lib/replies';
import { applyClientReplies, simulateAnswers, undoClientChanges } from '../lib/replies';
import { loadSample, sampleAnalysisId } from '../lib/samples';
import { useBriefStore } from '../state/briefStore';
import {
  closeDialogs,
  fill,
  go,
  openDialog,
  press,
  reveal,
  sleep,
  Stopped,
  visible,
  waitFor,
} from './dom';

/** The example the tour walks through: a gym app request (Confirmed, Unclear and Missing all show). */
export const TOUR_SAMPLE = 'gym-app';
export const TOUR_BRIEF = sampleAnalysisId(TOUR_SAMPLE);
const REVIEW = `/app/review/${TOUR_BRIEF}`;
const BRIEF = `/app/brief/${TOUR_BRIEF}`;

/** The simulated client's answers, to the example's own questions. */
export const TOUR_ANSWERS: readonly Pick<ShareAnswer, 'questionId' | 'text' | 'choice'>[] = [
  { questionId: 'q-unclear-deadline', text: 'Yes, by then', choice: 0 },
  { questionId: 'q-missing-app_platforms', text: 'Both', choice: 2 },
  {
    questionId: 'q-missing-core_flows',
    text: 'Book a class, track a workout and see their plan',
  },
  { questionId: 'q-missing-budget', text: 'Above ₹50,000', choice: 3 },
  {
    questionId: 'q-unclear-reference_sites',
    text: 'Just the class booking and workout tracking, not their design',
  },
];
/** How many questions the simulated share link asked. */
const ASKED = 7;

/** The client's later message, for the scope-creep check: one new ask and one changed deadline. */
export const TOUR_MESSAGE =
  'Hi! Can you also add a diet plan section where members can see their meal plans? And we need it in 1 month now, not 2.';

/** The simulated answers, as if they came through a share link a minute ago. */
export function simulatedLink(analysis: Analysis, now = Date.now()): LinkAnswers {
  const answers = TOUR_ANSWERS.flatMap((answer, i) => {
    const question = analysis.questions.find((q) => q.id === answer.questionId);
    if (!question) return [];
    const at = new Date(now - (TOUR_ANSWERS.length - i) * 15_000).toISOString();
    return [{ ...answer, question: question.text, at }];
  });
  return {
    shareId: 'tour',
    answers: {
      answers,
      questions: ASKED,
      updatedAt: answers.at(-1)?.at ?? new Date(now).toISOString(),
    },
  };
}

export interface TourContext {
  signal: AbortSignal;
  phone: boolean;
}

export interface BeatView {
  /** What to point at; none puts the card in the middle. */
  target: HTMLElement | null;
  /** Values for the step's text. */
  values?: Record<string, string | number>;
  /** Runs once the card is showing, e.g. applying the answers so the gauge moves in front of you. */
  after?: (signal: AbortSignal) => Promise<void>;
}

export interface Beat {
  /** Its strings are under tour.<id>. */
  id: string;
  /** 1–8, the "step n of 8" it belongs to; 0 for the closing card. */
  chapter: number;
  /** The Next button's words, when it does something (tour.<next>). */
  next?: 'apply';
  enter: (ctx: TourContext) => Promise<BeatView>;
}

export const CHAPTERS = 8;

let sample: Promise<Analysis | null> | undefined;
/** The example as it ships, loaded once per tour (fetched again if it failed). */
export async function cleanSample(): Promise<Analysis> {
  sample ??= loadSample(TOUR_SAMPLE);
  const analysis = await sample;
  if (!analysis) {
    sample = undefined;
    throw new Error('tour sample unavailable');
  }
  return analysis;
}
/** Forgets the loaded example (a new tour starts from the file again). */
export function forgetSample(): void {
  sample = undefined;
}

const store = () => useBriefStore.getState();

/** The example as it ships: no answers in, no scope agreed, no simulated answers waiting. */
async function clean(): Promise<Analysis> {
  const analysis = await cleanSample();
  if (store().analysis !== analysis) store().show(analysis);
  simulateAnswers(TOUR_BRIEF, null);
  return analysis;
}

/** The example with the simulated answers waiting to be reviewed. */
async function answersWaiting(): Promise<{ analysis: Analysis; link: LinkAnswers }> {
  const analysis = await clean();
  const link = simulatedLink(analysis);
  simulateAnswers(TOUR_BRIEF, link);
  return { analysis, link };
}

/** The example with the simulated answers applied (for the scope steps). */
async function answersIn(): Promise<void> {
  const current = store().analysis;
  if (current?.id === TOUR_BRIEF && current.changes?.length) return;
  const { link } = await answersWaiting();
  applyClientReplies(toReplies(link.shareId, link.answers.answers));
}

/** Room the tour keeps clear when it scrolls: the header, the Brief's tab bar, the card on a phone. */
const clearance = (ctx: TourContext, top = 96) => ({ top, bottom: ctx.phone ? 300 : 32 });

async function point(
  find: () => HTMLElement | null,
  ctx: TourContext,
  top?: number,
): Promise<HTMLElement | null> {
  const el = await waitFor(find, ctx.signal);
  if (el) await reveal(el, clearance(ctx, top), ctx.signal);
  return el;
}

/** The Review page with one of its piles open (0 Confirmed, 1 Unclear). */
async function pile(index: number, ctx: TourContext): Promise<HTMLElement | null> {
  await closeDialogs(ctx.signal);
  await clean();
  await go(REVIEW, ctx.signal);
  const list = await waitFor(() => visible('[data-tour="piles"] [role="tablist"]'), ctx.signal);
  const tab = list?.querySelectorAll<HTMLElement>('[role="tab"]')[index];
  if (tab?.getAttribute('aria-selected') !== 'true') press(tab ?? null);
  await waitFor(() => tab?.getAttribute('aria-selected') === 'true', ctx.signal, 2000);
  return list;
}

/** The Brief page, in the working view or the client's. */
async function brief(view: 'edit' | 'client', ctx: TourContext, search = ''): Promise<void> {
  await go(BRIEF, ctx.signal);
  const radio = await waitFor(
    () => document.querySelector<HTMLInputElement>(`input[type="radio"][value="${view}"]`),
    ctx.signal,
  );
  if (radio && !radio.checked) press(radio);
  await waitFor(() => radio?.checked, ctx.signal, 2000);
  if (search) await go(`${BRIEF}${search}`, ctx.signal);
}

/** The Scope tab with the scope agreed (agreeing it with the real button if it isn't yet). */
async function scopeAgreed(ctx: TourContext): Promise<HTMLElement | null> {
  await closeDialogs(ctx.signal);
  await answersIn();
  await brief('edit', ctx, '?tab=scope');
  if (!store().analysis?.scopeVersions?.length) {
    press(await waitFor(() => visible('[data-tour="scope-agree"]'), ctx.signal));
  }
  await waitFor(() => visible('[data-tour="scope-new"]'), ctx.signal);
  return document.getElementById('sec-scopeGuard');
}

export const BEATS: readonly Beat[] = [
  {
    id: 'piles',
    chapter: 1,
    enter: async (ctx) => {
      const list = await pile(0, ctx);
      return { target: list && (await point(() => list, ctx)) };
    },
  },
  {
    id: 'quote',
    chapter: 2,
    enter: async (ctx) => {
      await pile(0, ctx);
      const card = await point(
        () => visible('[data-tour="piles"] [role="tabpanel"] [id^="point-"]'),
        ctx,
      );
      return { target: card };
    },
  },
  {
    id: 'readings',
    chapter: 3,
    enter: async (ctx) => {
      const analysis = await cleanSample();
      await pile(1, ctx);
      // The point the four readers disagreed on most (two or more readings that each got a reader).
      const split = analysis.points
        .filter((p) => p.status === 'unclear' && p.ambiguity)
        .map((p) => ({ p, counts: p.ambiguity!.readings.map((r) => r.count).filter(Boolean) }))
        .sort((a, b) => b.counts.length - a.counts.length)[0];
      const card = await point(
        () =>
          (split && visible(`#point-${CSS.escape(split.p.id)}`)) ||
          visible('[data-tour="piles"] [role="tabpanel"] [id^="point-"]'),
        ctx,
      );
      return {
        target: card,
        values: {
          phrase: split?.p.ambiguity?.phrase ?? '',
          split: split?.counts.join('–') ?? '',
        },
      };
    },
  },
  {
    id: 'brief',
    chapter: 4,
    enter: async (ctx) => {
      await closeDialogs(ctx.signal);
      await clean();
      await brief('edit', ctx);
      return { target: await point(() => visible('#brief-tabs [role="tablist"]'), ctx) };
    },
  },
  {
    id: 'client',
    chapter: 4,
    enter: async (ctx) => {
      await closeDialogs(ctx.signal);
      await clean();
      await brief('client', ctx);
      const doc = await point(
        () => document.getElementById('brief-tabs')?.closest('article') ?? null,
        ctx,
      );
      return { target: doc };
    },
  },
  {
    id: 'answers',
    chapter: 5,
    enter: async (ctx) => {
      await closeDialogs(ctx.signal);
      const { link } = await answersWaiting();
      await brief('edit', ctx);
      const banner = await point(() => visible('[data-tour="replies"]'), ctx);
      return {
        target: banner,
        values: { answered: link.answers.answers.length, total: link.answers.questions },
      };
    },
  },
  {
    id: 'review',
    chapter: 5,
    next: 'apply',
    enter: async (ctx) => {
      await closeDialogs(ctx.signal);
      await answersWaiting();
      await brief('edit', ctx);
      press(await waitFor(() => visible('[data-tour="replies"] button'), ctx.signal));
      const dialog = await openDialog(ctx.signal);
      // The answers, as the dialog opens (not scrolled: its title and Readiness line stay in view).
      return { target: (dialog && visible('ul', dialog)) ?? dialog };
    },
  },
  {
    id: 'gauge',
    chapter: 5,
    enter: async (ctx) => {
      await closeDialogs(ctx.signal);
      const { analysis, link } = await answersWaiting();
      await brief('edit', ctx);
      const replies = toReplies(link.shareId, link.answers.answers);
      const after = applyReplies(analysis, replies).analysis.readiness.score;
      // On a phone the gauge lives in the Tools sheet.
      if (ctx.phone) press(await waitFor(() => visible('[data-tour="tools"]'), ctx.signal));
      const gauge = await point(() => visible('[data-tour="gauge"]'), ctx);
      return {
        target: gauge,
        values: { from: analysis.readiness.score ?? 0, to: after ?? 0 },
        // Applied with the card up, so the gauge counts up in front of you.
        after: async (signal) => {
          await sleep(700, signal);
          const changes = applyClientReplies(replies);
          if (!changes.length) return;
          toast(i18next.t('replies.applied', { count: changes.length }), {
            action: {
              label: i18next.t('ui.undo'),
              onClick: () => undoClientChanges(changes.map((c) => c.id)),
            },
            duration: 6000,
          });
        },
      };
    },
  },
  {
    id: 'scope',
    chapter: 6,
    enter: async (ctx) => {
      const section = await scopeAgreed(ctx);
      return { target: section && (await point(() => section, ctx, 150)) };
    },
  },
  {
    id: 'creep',
    chapter: 6,
    enter: async (ctx) => {
      await scopeAgreed(ctx);
      press(visible('[data-tour="scope-new"]'));
      const dialog = await openDialog(ctx.signal);
      const field = dialog?.querySelector('textarea');
      if (!dialog || !field) return { target: dialog, values: { message: TOUR_MESSAGE } };
      fill(field, TOUR_MESSAGE);
      press(
        await waitFor(
          () => visible('[data-tour="scope-check"]:not([disabled])', dialog),
          ctx.signal,
        ),
      );
      const result = await point(() => visible('[data-tour="scope-result"]', dialog), ctx);
      return { target: result ?? dialog, values: { message: TOUR_MESSAGE } };
    },
  },
  {
    id: 'call',
    chapter: 7,
    enter: async (ctx) => {
      await closeDialogs(ctx.signal);
      await go('/app/call', ctx.signal);
      return { target: await point(() => visible('[data-tour="call"]'), ctx) };
    },
  },
  {
    id: 'trust',
    chapter: 8,
    enter: async (ctx) => {
      await go('/trust', ctx.signal);
      // The latest run, once it has loaded (the free server may still be waking up: then the page's intro).
      await waitFor(() => visible('[data-tour="trust"]'), ctx.signal);
      await waitFor(() => !document.querySelector('[data-tour-wait]'), ctx.signal, 8000);
      const target = await point(
        () => visible('[data-tour="trust-latest"]') ?? visible('[data-tour="trust"]'),
        ctx,
      );
      return { target };
    },
  },
  {
    id: 'end',
    chapter: 0,
    enter: async () => ({ target: null }),
  },
];

/** Puts the example back as it ships and drops the simulated answers (the tour leaves nothing behind). */
export async function tidyUp(): Promise<void> {
  await closeDialogs();
  simulateAnswers(TOUR_BRIEF, null);
  if (store().analysis?.id === TOUR_BRIEF) {
    const analysis = await sample?.catch(() => null);
    if (analysis) store().show(analysis);
  }
  forgetSample();
}

export { Stopped };
