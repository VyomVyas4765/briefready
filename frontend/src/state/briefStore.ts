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
  /** Opens a saved brief or a sample by id. Returns false if it doesn't exist. */
  open: (id: string) => Promise<boolean>;
  /** Shows an analysis that was loaded elsewhere (e.g. a precomputed sample). */
  show: (analysis: Analysis) => void;

  // Edits. Each re-derives (Missing, questions, readiness…) and autosaves.
  setProjectType: (type: ProjectTypeId) => void;
  /** Returns the problems if the edit adds numbers or names the client didn't give (the edit is not applied). */
  editStatement: (pointId: string, text: string) => EditProblem[];
  keepAsAssumption: (pointId: string, text: string, note?: string) => void;
  setPointStatus: (pointId: string, status: Point['status']) => void;
  deletePoint: (pointId: string) => () => void;
  addAnswer: (missing: MissingItem, text: string, note?: string) => void;
  dismissSlot: (slotId: string) => () => void;
  editQuestion: (id: string, text: string) => void;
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
  setNotes: (notes: string) => void;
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

let stream: { cancel: () => void } | null = null;
let saveTimer: number | undefined;

/** Puts the device-only parts (original text, mask map) back onto a result from the server. */
function withLocalInput(analysis: Analysis, local: AnalysisInput): Analysis {
  return {
    ...analysis,
    input: {
      ...analysis.input,
      ...(local.raw !== undefined ? { raw: local.raw } : {}),
      ...(local.maskMap ? { maskMap: local.maskMap } : {}),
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
      if (!before) return;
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
      const id = newId();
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
      const finish = (analysis: Analysis) => {
        set((s) => ({ analysis, run: { ...s.run, live: {} } }));
        scheduleSave();
      };

      stream = analyzeStream(
        request.input,
        {
          mode: request.mode,
          ...(request.typeHint ? { typeHint: request.typeHint } : {}),
          ...(request.forceRequest ? { forceRequest: true } : {}),
        },
        {
          onEvent: (event: AnalyzeEvent) => {
            if (event.type === 'stage') {
              set((s) => ({
                run: { ...s.run, stages: { ...s.run.stages, [event.stage]: event.status } },
              }));
            } else if (event.type === 'patch') {
              // Shallow merge by key; arrays replace (docs/02 §6).
              set((s) => ({ run: { ...s.run, live: { ...s.run.live, ...event.data } } }));
            }
          },
          onFallback: (reason) => {
            const analysis = quickResult();
            set((s) => ({ run: { ...s.run, quick: true, fallbackReason: reason } }));
            finish(analysis);
            // If the user starts editing the quick result, a late full result must not overwrite their work.
            const unsubscribe = useBriefStore.subscribe((state, prev) => {
              if (
                state.analysis !== prev.analysis &&
                prev.analysis?.id === id &&
                state.analysis?.id === id
              ) {
                editedSinceFallback = true;
                unsubscribe();
              }
            });
          },
          onDone: (result) => {
            if (get().run.quick && editedSinceFallback) return;
            const analysis = withLocalInput({ ...result, id }, request.input);
            set((s) => ({ run: { ...s.run, quick: false } }));
            finish(analysis);
          },
          onSettled: () => {
            set((s) => ({ run: { ...s.run, state: 'done' } }));
            stream = null;
          },
        },
      );
      return id;
    },

    cancel: () => {
      stream?.cancel();
      stream = null;
      set({ run: idleRun(), analysis: null });
    },

    open: async (id) => {
      if (get().analysis?.id === id) return true;
      if (get().run.state === 'streaming') return true;
      // Samples live as static files; the user's own briefs live on the device.
      const analysis = id.startsWith('sample-')
        ? await loadSample(id.slice('sample-'.length))
        : await getBrief(id);
      if (!analysis) return false;
      set({ analysis, run: idleRun(), saveState: 'saved' });
      return true;
    },

    show: (analysis) => {
      stream?.cancel();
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
    setNotes: (notes) => update((a) => ({ ...a, notes })),
  };
});
