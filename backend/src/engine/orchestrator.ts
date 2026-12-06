/**
 * Runs one analysis and streams it stage by stage: instant rules result → AI extraction → code verification →
 * Gap Simulator → derivation. Any AI failure falls back to the rules result, so a brief always comes out.
 */
import { createHash } from 'node:crypto';
import {
  ENGINE_VERSION,
  deriveAll,
  mergeProjectTypes,
  newId,
  rulesPipeline,
  applySafetyNet,
  verifyExtraction,
  type Analysis,
  type AnalysisDraft,
  type AnalyzeEvent,
  type AnalyzeRequest,
  type AnalyzeStage,
  type Notice,
} from '@briefready/shared';
import type { LRUCache } from 'lru-cache';
import type { LlmAdapter } from '../llm/LlmAdapter';
import { LlmError } from '../llm/LlmAdapter';
import type { Logger } from '../logger';
import { runExtraction } from './extract';
import { runGapSimulator } from './gap';
import { requestToInput } from './input';

export interface EngineTimeouts {
  extract: number;
  reader: number;
  embed: number;
  /** Hard cap for the whole request. */
  total: number;
}

/**
 * Extraction gets 12 s (spec: 25 s). Gemini Flash normally answers in 3–6 s; when it is overloaded, handing
 * over to the fallback early keeps the whole analysis around 15 s instead of 30+.
 */
export const DEFAULT_TIMEOUTS: EngineTimeouts = {
  extract: 12_000,
  reader: 20_000,
  embed: 10_000,
  total: 45_000,
};

export interface EngineDeps {
  /** null when no AI provider is configured: every analysis is rules-only. */
  llm: LlmAdapter | null;
  logger: Logger;
  analysisCache: LRUCache<string, Analysis>;
  embeddingCache: LRUCache<string, number[]>;
  timeouts?: Partial<EngineTimeouts>;
}

const RULES_MODE_NOTICE: Notice = {
  id: 'rules_mode',
  kind: 'rules_mode',
  message:
    "Quick mode: the AI isn't available right now, so these results come from BriefReady's built-in rules. They may miss some nuance.",
};

export function cacheKey(request: AnalyzeRequest): string {
  return createHash('sha256')
    .update(
      [
        ENGINE_VERSION,
        request.mode,
        request.kind,
        request.typeHint ?? '',
        request.forceRequest ? 'force' : '',
        JSON.stringify(request.mediaSkipped ?? null),
        JSON.stringify(request.truncated ?? null),
        request.text,
      ].join('\n'),
    )
    .digest('hex');
}

/** The final document never carries device-only fields (raw text, mask map). */
function forClient(analysis: Analysis): Analysis {
  const { raw: _raw, maskMap: _maskMap, ...input } = analysis.input;
  return { ...analysis, input };
}

export async function runAnalysis(
  request: AnalyzeRequest,
  deps: EngineDeps,
  emit: (event: AnalyzeEvent) => void,
  clientSignal?: AbortSignal,
): Promise<Analysis> {
  const timeouts = { ...DEFAULT_TIMEOUTS, ...deps.timeouts };
  const started = performance.now();
  const timings: Record<string, number> = {};
  const lap = (name: string, from: number) =>
    (timings[name] = Math.round(performance.now() - from));
  const log = deps.logger;

  const key = cacheKey(request);
  const cached = deps.analysisCache.get(key);
  if (cached) {
    emit({ type: 'accepted', analysisId: cached.id, engineVersion: ENGINE_VERSION, cached: true });
    emit({ type: 'done', analysis: cached });
    log.info({ analysisId: cached.id, cached: true }, 'analysis served from cache');
    return cached;
  }

  const id = newId();
  emit({ type: 'accepted', analysisId: id, engineVersion: ENGINE_VERSION, cached: false });
  const stage = (name: AnalyzeStage, status: 'started' | 'done' | 'failed') =>
    emit({ type: 'stage', stage: name, status });

  // The instant rules result: the base, and the fallback.
  const input = requestToInput(request);
  let t = performance.now();
  const base = rulesPipeline(input, {
    id,
    mode: request.mode,
    ...(request.typeHint ? { typeHint: request.typeHint } : {}),
    ...(request.forceRequest ? { forceRequest: true } : {}),
  });
  lap('rules', t);
  emit({ type: 'patch', data: { highlights: base.highlights, projectTypes: base.projectTypes } });

  const finishWithRules = (reason: string): Analysis => {
    const analysis = forClient({
      ...base,
      engineMode: 'rules',
      notices: [RULES_MODE_NOTICE, ...base.notices.filter((n) => n.kind !== 'rules_mode')],
      timings: { ...timings, total: Math.round(performance.now() - started) },
    });
    emit({ type: 'notice', notice: RULES_MODE_NOTICE });
    emit({ type: 'done', analysis });
    log.info(
      { analysisId: id, engineMode: 'rules', reason, timings: analysis.timings },
      'analysis done',
    );
    return analysis;
  };

  const llm = deps.llm;
  if (!llm) return finishWithRules('no AI provider configured');

  // One controller for the whole request: the client leaving, or the hard time cap.
  const controller = new AbortController();
  const onClientAbort = () => controller.abort(new Error('client closed the connection'));
  clientSignal?.addEventListener('abort', onClientAbort, { once: true });
  const cap = setTimeout(() => controller.abort(new Error('time cap')), timeouts.total);
  const signal = controller.signal;

  try {
    // ── Extraction ──
    stage('extract', 'started');
    t = performance.now();
    let extraction;
    try {
      extraction = await runExtraction(llm, input, {
        mode: request.mode,
        typeCandidates: base.projectTypes,
        timeoutMs: timeouts.extract,
        signal,
      });
    } catch (error) {
      lap('extract', t);
      stage('extract', 'failed');
      const kind = error instanceof LlmError ? error.kind : 'unknown';
      return finishWithRules(`extraction failed (${kind})`);
    }
    lap('extract', t);
    stage('extract', 'done');

    // ── Code verification ──
    stage('verify', 'started');
    t = performance.now();
    const verified = verifyExtraction(extraction.output, input);
    const projectTypes = mergeProjectTypes(
      base.projectTypes,
      verified.projectTypes,
      request.typeHint,
    );
    const isProjectRequest = request.forceRequest ? true : verified.isProjectRequest;
    const injectionDetected = verified.injectionDetected || base.injectionDetected;
    const contradicted = new Set(
      base.aids.contradictions.map((c) => c.slotId).filter((slot): slot is string => Boolean(slot)),
    );
    const verifiedPoints = applySafetyNet(base.points, verified.points, contradicted);
    timings.droppedQuotes = verified.droppedQuotes;
    timings.groundingFixes = verified.groundingFixes;
    lap('verify', t);
    stage('verify', 'done');
    emit({
      type: 'patch',
      data: { points: verifiedPoints, projectTypes, isProjectRequest, injectionDetected },
    });

    const draft: AnalysisDraft = {
      ...base,
      engineMode: 'full',
      title: '',
      projectTypes,
      isProjectRequest,
      injectionDetected,
      points: verifiedPoints,
      notices: [],
      aids: {
        loadedWords: [],
        inclusions: verified.inclusions,
        likeRefs: [],
        contradictions: verified.contradictions,
        risks: [],
        agreedPhrases: [],
      },
    };
    delete draft.questions;
    delete draft.checklist;
    delete draft.materials;

    // ── Gap Simulator (readers + clustering) ──
    if (isProjectRequest && !signal.aborted) {
      stage('readers', 'started');
      t = performance.now();
      try {
        const gap = await runGapSimulator({
          llm,
          input,
          highlights: base.highlights,
          points: verifiedPoints,
          extraPhrases: verified.extraPhrases,
          embeddingCache: deps.embeddingCache,
          timeouts,
          signal,
        });
        lap('readers', t);
        stage('readers', gap.readersAnswered >= 2 || gap.phrases === 0 ? 'done' : 'failed');
        stage('cluster', 'started');
        stage('cluster', 'done');
        draft.points = gap.points;
        draft.aids = { ...draft.aids!, agreedPhrases: gap.agreedPhrases };
        if (gap.phrases && gap.readersAnswered >= 2 && gap.readersAnswered < 4) {
          draft.notices = [
            {
              id: 'partial_readers',
              kind: 'partial_readers',
              message: `${gap.readersAnswered} of 4 readers answered, so the readings are based on fewer views.`,
            },
          ];
        }
        timings.readersAnswered = gap.readersAnswered;
        emit({ type: 'patch', data: { points: gap.points } });
      } catch {
        lap('readers', t);
        stage('readers', 'failed');
      }
    }

    // ── Derive (pure) ──
    stage('derive', 'started');
    t = performance.now();
    const derived = deriveAll(draft);
    lap('derive', t);
    timings.total = Math.round(performance.now() - started);
    const analysis = forClient({ ...derived, timings });
    emit({
      type: 'patch',
      data: {
        title: analysis.title,
        missing: analysis.missing,
        questions: analysis.questions,
        aids: analysis.aids,
        materials: analysis.materials,
        readiness: analysis.readiness,
        checklist: analysis.checklist,
        notices: analysis.notices,
        ...(analysis.sitemap ? { sitemap: analysis.sitemap } : {}),
      },
    });
    stage('derive', 'done');
    emit({ type: 'done', analysis });
    deps.analysisCache.set(key, analysis);
    log.info(
      {
        analysisId: id,
        engineMode: 'full',
        provider: extraction.provider,
        repaired: extraction.repaired,
        tokens: extraction.usage,
        timings,
      },
      'analysis done',
    );
    return analysis;
  } finally {
    clearTimeout(cap);
    clientSignal?.removeEventListener('abort', onClientAbort);
  }
}
