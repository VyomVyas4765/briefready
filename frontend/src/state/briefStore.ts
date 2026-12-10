import type {
  Analysis,
  AnalysisInput,
  AnalyzeEvent,
  AnalyzeStage,
  ChecklistItem,
  EditProblem,
  MissingItem,
  Mode,
  Point,
  ProjectTypeId,
  Question,
  Quote,
  Span,
} from '@briefready/shared';
import {
  applyEdit,
  checkEdit,
  deriveAll,
  ENGINE,
  keepAsAssumption,
  newId,
  rulesPipeline,
} from '@briefready/shared';
import { create } from 'zustand';
import { getBrief, saveBrief } from '../db/db';
import type { FallbackReason } from '../engine/analyzeClient';
import { analyzeStream } from '../engine/analyzeClient';
import { apiIsAwake, markApiAwake, wakeApi } from '../lib/apiWake';
import { loadSample } from '../lib/samples';

export type RunState = 'idle' | 'streaming' | 'done';
export type ServerStageStatus = 'pending' | 'started' | 'done' | 'failed';
export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

/** What started an analysis, kept so it can be re-run ("Try full analysis again", "Analyse anyway"). */
export interface RunRequest {
  input: AnalysisInput;
  mode: Mode;
  typeHint?: ProjectTypeId;
  forceRequest?: boolean;
}

export interface Run {
  state: RunState;
  request: RunRequest | null;
  stages: Record<AnalyzeStage, ServerStageStatus>;
  /** Results so far, while streaming (points, then derived parts). */
  live: Partial<Analysis>;
  /** Quick mode is showing; `fallbackReason` says why. */
  quick: boolean;
  fallbackReason?: FallbackReason;
  /** The full result, held back because the user had already started editing the quick one. */
  upgrade?: Analysis;
}

const STAGES: AnalyzeStage[] = ['extract', 'verify', 'readers', 'cluster', 'derive'];
const freshStages = () =>
  Object.fromEntries(STAGES.map((s) => [s, 'pending'])) as Record<AnalyzeStage, ServerStageStatus>;
const idleRun = (): Run => ({
  state: 'idle',
  request: null,
  stages: freshStages(),
  live: {},
  quick: false,
});

interface BriefStore {
  /** The open brief: final (or quick-mode) results, edited in place. */
  analysis: Analysis | null;
  run: Run;
  saveState: SaveState;
  /** The Home text, kept so "Edit text" and Cancel return to it. */
  draftText: string;
  setDraftText: (text: string) => void;

  /** Starts a live analysis and returns its id (the Review URL). */
  analyse: (request: RunRequest) => string;
  cancel: () => void;
  /** Swaps the quick results (and any edits to them) for the full analysis that arrived later. */
  applyUpgrade: () => void;
  /** Opens a saved brief or a sample by id. Returns false if it doesn't exist. */
  open: (id: string) => Promise<boolean>;
  /** Shows an analysis that was loaded elsewhere (e.g. a precomputed sample). */
  show: (analysis: Analysis) => void;

  // Edits. Each re-derives (Missing, questions, readiness…) and autosaves.
  setProjectType: (type: ProjectTypeId) => void;
  /** Returns the problems if the edit adds numbers or names the client didn't give (the edit is not applied). */
  editStatement: (pointId: string, text: string) => EditProblem[];
  keepAsAssumption: (pointId: string, text: string, note?: string) => void;
  /**
   * "Pick a different quote": re-grounds an edited statement on words the user selected. Returns the
   * problems if those words don't support it either (nothing changes then).
   */
  requote: (
    pointId: string,
    words: { span: Span; messageId?: string },
    statement: string,
  ) => EditProblem[];
  /** Select-to-add: a point from the client's own words. Returns the new point's id. */
  addPointFromWords: (
    words: { span: Span; messageId?: string },
    status: 'confirmed' | 'unclear',
    statement: string,
  ) => string;
  setPointStatus: (pointId: string, status: Point['status']) => void;
  deletePoint: (pointId: string) => () => void;
  addAnswer: (missing: MissingItem, text: string, note?: string) => void;
  dismissSlot: (slotId: string) => () => void;
  editQuestion: (id: string, text: string) => void;
  /** Client mode: the client's own answer to a question (empty clears it). */
  answerQuestion: (id: string, answer: string) => void;
  moveQuestion: (id: string, direction: -1 | 1) => void;
  deleteQuestion: (id: string) => () => void;
  addQuestion: (text: string) => void;
  showQuestion: (id: string) => void;
  toggleChecklist: (id: string, done: boolean) => void;
  editChecklist: (id: string, label: string) => void;
  moveChecklist: (id: string, direction: -1 | 1) => void;
  deleteChecklist: (id: string) => () => void;
  addChecklist: (label: string) => void;
  setMaterialState: (id: string, state: Analysis['materials'][number]['state']) => void;
  setTitle: (title: string) => void;
  setSummary: (summary: string | undefined) => void;
  /** The client version's closing message (undefined brings back the suggested one). */
  setNextStep: (text: string | undefined) => void;
  setNotes: (notes: string) => void;

  /**
   * Applies a change worked out elsewhere, then re-derives and saves like any edit. The client's answers
   * use it (lib/replies.ts), so their code loads with the brief pages rather than with Home.
   */
  transform: (change: (analysis: Analysis) => Analysis) => void;
  /** Answers the user chose not to apply: they stop showing as new. */
  skipReplies: (replyIds: readonly string[]) => void;
}

/**
 * Puts a question at the end of the visible top 7: one you added, or one brought up from "More questions".
 * When the top 7 is full, the lowest generated question makes room, so questions you added or moved stay
 * visible. Questions you pinned (edited, moved or added) keep their order.
 */
export function pinAtEndOfVisible(questions: readonly Question[], question: Question): Question[] {
  const pinned = (q: Question) => q.edited || q.source.type === 'user';
  const others = questions.filter((q) => q.id !== question.id);
  let visible = others.filter((q) => q.visible).sort((a, b) => a.rank - b.rank);
  if (visible.length >= ENGINE.MAX_VISIBLE_QUESTIONS) {
    const drop = [...visible].reverse().find((q) => !pinned(q));
    if (drop) visible = visible.filter((q) => q !== drop);
  }
  const order = [...visible, question];
  const rank = new Map(order.map((q, i) => [q.id, i + 1]));
  return [
    ...others.map((q) => (pinned(q) && rank.has(q.id) ? { ...q, rank: rank.get(q.id)! } : q)),
    { ...question, rank: order.length, visible: true, edited: true },
  ];
}

/** A quote for words the user picked in the original request (exact by construction). */
function quoteOf(analysis: Analysis, words: { span: Span; messageId?: string }): Quote {
  return {
    text: analysis.input.masked.slice(words.span.start, words.span.end),
    span: words.span,
    match: 'exact',
    ...(words.messageId ? { messageId: words.messageId } : {}),
  };
}

let stream: { cancel: () => void } | null = null;
/** The id of the analysis in progress; a run that is no longer current must not touch the store. */
let runId: string | null = null;
let saveTimer: number | undefined;

/**
 * Puts the device-only parts back onto a result from the server: the original text, the mask map, and what
 * only the browser knows about each message (its time, its moment in a voice note, its bubble in a
 * screenshot).
 */
export function withLocalInput(analysis: Analysis, local: AnalysisInput): Analysis {
  const byId = new Map((local.messages ?? []).map((m) => [m.id, m]));
  const messages = analysis.input.messages?.map((message) => {
    const mine = byId.get(message.id);
    if (!mine) return message;
    const { at, startMs, endMs, image, box } = mine;
    return {
      ...message,
      ...(at !== undefined ? { at } : {}),
      ...(startMs !== undefined ? { startMs } : {}),
      ...(endMs !== undefined ? { endMs } : {}),
      ...(image !== undefined ? { image } : {}),
      ...(box ? { box } : {}),
    };
  });
  return {
    ...analysis,
    input: {
      ...analysis.input,
      ...(local.raw !== undefined ? { raw: local.raw } : {}),
      ...(local.maskMap ? { maskMap: local.maskMap } : {}),
      ...(messages ? { messages } : {}),
      ...(local.media ? { media: local.media } : {}),
    },
  };
}

export const useBriefStore = create<BriefStore>((set, get) => {
  /** Applies a change to the open brief, re-derives, and schedules a save. */
  const update = (change: (analysis: Analysis) => Analysis) => {
    const current = get().analysis;
    if (!current) return;
    const next = deriveAll({ ...change(current), updatedAt: new Date().toISOString() });
    set({ analysis: next });
    scheduleSave();
  };
  /** Snapshot for Undo: restores the brief exactly as it was. */
  const undoable = (change: (analysis: Analysis) => Analysis): (() => void) => {
    const before = get().analysis;
    update(change);
    return () => {
      // The Undo toast outlives the page: never restore one brief over another the user has since opened.
      if (!before || get().analysis?.id !== before.id) return;
      set({ analysis: { ...before, updatedAt: new Date().toISOString() } });
      scheduleSave();
    };
  };
  const scheduleSave = () => {
    window.clearTimeout(saveTimer);
    set({ saveState: 'saving' });
    // Debounced, so typing doesn't write on every keystroke (docs/04 §6: 400ms).
    saveTimer = window.setTimeout(() => {
      const analysis = get().analysis;
      if (!analysis || analysis.isSample) {
        set({ saveState: 'saved' });
        return;
      }
      saveBrief(analysis).then(
        () => set({ saveState: 'saved' }),
        () => set({ saveState: 'failed' }),
      );
    }, 400);
  };
  const mapPoint = (pointId: string, fn: (p: Point) => Point) => (a: Analysis) => ({
    ...a,
    points: a.points.map((p) => (p.id === pointId ? fn(p) : p)),
  });
  const sortedQuestions = (a: Analysis) => [...a.questions].sort((x, y) => x.rank - y.rank);

  return {
    analysis: null,
    run: idleRun(),
    saveState: 'idle',
    draftText: '',
    setDraftText: (text) => set({ draftText: text }),

    analyse: (request) => {
      stream?.cancel();
      stream = null;
      const id = newId();
      runId = id;
      set({
        analysis: null,
        saveState: 'idle',
        run: { ...idleRun(), state: 'streaming', request },
      });

      const quickResult = () =>
        rulesPipeline(request.input, {
          id,
          mode: request.mode,
          quickModeNotice: true,
          ...(request.typeHint ? { typeHint: request.typeHint } : {}),
          ...(request.forceRequest ? { forceRequest: true } : {}),
        });
      let editedSinceFallback = false;
      let fellBack = false;
      /** False once the user has opened another brief while this one was still running. */
      const onScreen = () => {
        const open = get().analysis;
        return runId === id && (!open || open.id === id);
      };
      const finish = (analysis: Analysis) => {
        set((s) => ({ analysis, run: { ...s.run, live: {} } }));
        scheduleSave();
      };

      const fallback = (reason: FallbackReason) => {
        // Quick results show once; a later failure of the same run doesn't replace them (or the user's edits).
        if (fellBack || runId !== id) return;
        fellBack = true;
        const analysis = quickResult();
        set((s) => ({ run: { ...s.run, quick: true, fallbackReason: reason } }));
        finish(analysis);
        // If the user starts editing the quick result, a late full result must not overwrite their work.
        // Stops listening once they do, or once another brief is open.
        const unsubscribe = useBriefStore.subscribe((state, prev) => {
          if (runId !== id || state.analysis?.id !== id) {
            if (state.analysis) unsubscribe();
            return;
          }
          if (state.analysis !== prev.analysis && prev.analysis?.id === id) {
            editedSinceFallback = true;
            unsubscribe();
          }
        });
      };

      const startStream = () =>
        analyzeStream(
          request.input,
          {
            mode: request.mode,
            ...(request.typeHint ? { typeHint: request.typeHint } : {}),
            ...(request.forceRequest ? { forceRequest: true } : {}),
          },
          {
            onEvent: (event: AnalyzeEvent) => {
              if (!onScreen()) return;
              if (event.type === 'stage') {
                set((s) => ({
                  run: { ...s.run, stages: { ...s.run.stages, [event.stage]: event.status } },
                }));
              } else if (event.type === 'patch') {
                // Shallow merge by key; arrays replace (docs/02 §6).
                set((s) => ({ run: { ...s.run, live: { ...s.run.live, ...event.data } } }));
              }
            },
            onFallback: fallback,
            onDone: (result) => {
              markApiAwake();
              if (runId !== id) return;
              const analysis = withLocalInput({ ...result, id }, request.input);
              // The user moved on to another brief: keep the full result in My briefs (unless they edited the
              // quick one, which is already saved), but don't swap it in over what they're looking at.
              if (!onScreen()) {
                if (!editedSinceFallback) void saveBrief(analysis).catch(() => undefined);
                return;
              }
              if (get().run.quick && editedSinceFallback) {
                set((s) => ({ run: { ...s.run, upgrade: analysis } }));
                return;
              }
              set((s) => ({ run: { ...s.run, quick: false } }));
              finish(analysis);
            },
            onSettled: () => {
              if (runId !== id) return;
              if (onScreen()) set((s) => ({ run: { ...s.run, state: 'done' } }));
              stream = null;
            },
          },
        );

      if (apiIsAwake()) {
        stream = startStream();
      } else {
        // The server is asleep or unchecked: show quick results now, send the request once it answers,
        // and let the full result replace them when it lands.
        fallback('waking');
        void wakeApi().then((awake) => {
          if (runId !== id) return;
          if (awake) stream = startStream();
          else set((s) => ({ run: { ...s.run, state: 'done' } }));
        });
      }
      return id;
    },

    cancel: () => {
      stream?.cancel();
      stream = null;
      runId = null;
      set({ run: idleRun(), analysis: null });
    },

    applyUpgrade: () => {
      const upgrade = get().run.upgrade;
      if (!upgrade) return;
      set((s) => ({ run: { ...s.run, quick: false, upgrade: undefined } }));
      set({ analysis: { ...upgrade, updatedAt: new Date().toISOString() } });
      scheduleSave();
    },

    open: async (id) => {
      if (get().analysis?.id === id) return true;
      // The analysis in progress has no stored copy yet; Review shows it from the run.
      if (get().run.state === 'streaming' && runId === id) return true;
      // Samples live as static files; the user's own briefs live on the device (which can be unavailable,
      // e.g. storage blocked by the browser: then the brief is reported as not found, not left loading).
      const analysis = id.startsWith('sample-')
        ? await loadSample(id.slice('sample-'.length))
        : await getBrief(id).catch(() => undefined);
      if (!analysis) return false;
      set({ analysis, run: idleRun(), saveState: 'saved' });
      return true;
    },

    show: (analysis) => {
      stream?.cancel();
      stream = null;
      runId = null;
      set({ analysis, run: idleRun(), saveState: 'saved' });
    },

    setProjectType: (type) =>
      update((a) => ({ ...a, projectTypes: [{ id: type, confidence: 1, source: 'user' }] })),

    editStatement: (pointId, text) => {
      const point = get().analysis?.points.find((p) => p.id === pointId);
      if (!point) return [];
      const check = checkEdit(point, text);
      if (!check.ok) return check.problems;
      update(mapPoint(pointId, (p) => applyEdit(p, text)));
      return [];
    },
    keepAsAssumption: (pointId, text, note) =>
      update(mapPoint(pointId, (p) => keepAsAssumption(p, text, note))),
    requote: (pointId, words, statement) => {
      const analysis = get().analysis;
      const point = analysis?.points.find((p) => p.id === pointId);
      if (!analysis || !point) return [];
      const quote = quoteOf(analysis, words);
      const check = checkEdit({ ...point, quotes: [quote] }, statement);
      if (!check.ok) return check.problems;
      update(
        mapPoint(pointId, (p) => ({
          ...applyEdit({ ...p, quotes: [quote] }, statement),
          status: 'confirmed',
          grounding: 'verified',
        })),
      );
      return [];
    },
    addPointFromWords: (words, status, statement) => {
      const id = `u-point-${newId()}`;
      update((a) => {
        const point: Point = {
          id,
          statement,
          status,
          kind: 'other',
          slotId: 'other',
          quotes: [quoteOf(a, words)],
          origin: 'user',
          grounding: 'verified',
          whoDecides: 'client',
          impact: 3,
          flags: [],
          edited: true,
        };
        return { ...a, points: [...a.points, point] };
      });
      return id;
    },
    setPointStatus: (pointId, status) =>
      update(mapPoint(pointId, (p) => ({ ...p, status, edited: true }))),
    deletePoint: (pointId) =>
      undoable((a) => ({ ...a, points: a.points.filter((p) => p.id !== pointId) })),

    addAnswer: (missing, text, note) =>
      update((a) => {
        const point: Point = {
          id: `u-${missing.slotId}-${newId()}`,
          statement: text,
          status: 'assumption',
          kind: 'other',
          slotId: missing.slotId,
          quotes: [],
          origin: 'user',
          grounding: 'unsupported',
          whoDecides: missing.whoDecides,
          impact: missing.impact,
          flags: [],
          ...(note ? { note } : {}),
        };
        return { ...a, points: [...a.points, point] };
      }),
    dismissSlot: (slotId) =>
      undoable((a) => ({
        ...a,
        dismissedSlots: [...new Set([...(a.dismissedSlots ?? []), slotId])],
      })),

    answerQuestion: (id, answer) =>
      update((a) => ({
        ...a,
        questions: a.questions.map((q) => {
          if (q.id !== id) return q;
          const { answer: _previous, ...rest } = q;
          return answer.trim() ? { ...rest, answer } : rest;
        }),
      })),
    editQuestion: (id, text) =>
      update((a) => ({
        ...a,
        questions: a.questions.map((q) => (q.id === id ? { ...q, text, edited: true } : q)),
      })),
    moveQuestion: (id, direction) =>
      update((a) => {
        const list = sortedQuestions(a);
        const i = list.findIndex((q) => q.id === id);
        const j = i + direction;
        if (i < 0 || j < 0 || j >= list.length) return a;
        // Both swapped questions are pinned at their new ranks; derivation keeps pinned questions in place.
        const swapped = list.map((q, k): Question => {
          if (k === i) return { ...q, rank: list[j]!.rank, edited: true };
          if (k === j) return { ...q, rank: list[i]!.rank, edited: true };
          return q;
        });
        return { ...a, questions: swapped };
      }),
    deleteQuestion: (id) =>
      undoable((a) => ({
        ...a,
        questions: a.questions.filter((q) => q.id !== id),
        removedQuestions: [...new Set([...(a.removedQuestions ?? []), id])],
      })),
    addQuestion: (text) =>
      update((a) => {
        const question: Question = {
          id: `q-user-${newId()}`,
          text,
          options: [],
          allowOther: true,
          source: { type: 'user', refId: 'user' },
          slotId: 'other',
          impact: 0,
          rank: 0,
          visible: true,
          edited: true,
        };
        return { ...a, questions: pinAtEndOfVisible(a.questions, question) };
      }),
    showQuestion: (id) =>
      update((a) => {
        // "More questions": bring a hidden one into the top 7, at the end of the visible list.
        const question = a.questions.find((q) => q.id === id);
        return question ? { ...a, questions: pinAtEndOfVisible(a.questions, question) } : a;
      }),

    toggleChecklist: (id, done) =>
      update((a) => ({
        ...a,
        checklist: a.checklist.map((c) => (c.id === id ? { ...c, done } : c)),
      })),
    editChecklist: (id, label) =>
      update((a) => ({
        ...a,
        checklist: a.checklist.map((c) => (c.id === id ? { ...c, label, edited: true } : c)),
      })),
    moveChecklist: (id, direction) =>
      update((a) => {
        const list = [...a.checklist];
        const i = list.findIndex((c) => c.id === id);
        const j = i + direction;
        if (i < 0 || j < 0 || j >= list.length) return a;
        [list[i], list[j]] = [list[j]!, list[i]!];
        return { ...a, checklist: list };
      }),
    deleteChecklist: (id) =>
      undoable((a) => ({
        ...a,
        checklist: a.checklist.filter((c) => c.id !== id),
        removedChecklist: [...new Set([...(a.removedChecklist ?? []), id])],
      })),
    addChecklist: (label) =>
      update((a) => {
        const item: ChecklistItem = {
          id: `chk-user-${newId()}`,
          label,
          status: 'to_be_confirmed',
          done: false,
          origin: 'user',
        };
        return { ...a, checklist: [...a.checklist, item] };
      }),
    setMaterialState: (id, state) =>
      update((a) => ({
        ...a,
        materials: a.materials.map((m) => (m.id === id ? { ...m, state } : m)),
      })),
    setTitle: (title) => update((a) => ({ ...a, title: title.trim() || a.title })),
    setSummary: (summary) =>
      update((a) => {
        const next = { ...a };
        if (summary === undefined) delete next.summaryOverride;
        else next.summaryOverride = summary;
        return next;
      }),
    setNextStep: (text) =>
      update((a) => {
        const next = { ...a };
        if (text === undefined) delete next.nextStep;
        else next.nextStep = text;
        return next;
      }),
    setNotes: (notes) => update((a) => ({ ...a, notes })),

    transform: (change) => update(change),
    skipReplies: (replyIds) =>
      update((a) => ({
        ...a,
        skippedReplies: [...new Set([...(a.skippedReplies ?? []), ...replyIds])],
      })),
  };
});

// Development only: lets browser tests and the console inspect the store. Stripped from production builds.
if (import.meta.env.DEV) {
  (window as unknown as { __briefStore?: typeof useBriefStore }).__briefStore = useBriefStore;
}
