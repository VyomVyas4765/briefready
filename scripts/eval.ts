/**
 * Internal eval: runs the full engine over data/samples.json and data/edge-cases.json and reports the quality
 * metrics from the spec. Real-AI runs write scripts/eval-results.json.
 *
 *   npm run eval                       real AI from backend/.env (spaced out for free-tier rate limits)
 *   npm run eval -- --mock             mock AI (no key, instant)
 *   npm run eval -- --only samples     samples only (or: edge)
 *   npm run eval -- --case long-text   one case
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  ENGINE_VERSION,
  ground,
  parseWhatsApp,
  prepareChatInput,
  prepareTextInput,
  type Analysis,
  type AnalysisInput,
  type Mode,
} from '../shared/src/index';
import {
  failedExpectations,
  type EdgeCase,
  type Expectations,
  type Sample,
} from '../shared/test/expectations-check';
import { createCaches } from '../backend/src/cache';
import { runAnalysis } from '../backend/src/engine/orchestrator';
import { parseEnv } from '../backend/src/env';
import { createLlmFromEnv } from '../backend/src/llm';
import type { LlmAdapter } from '../backend/src/llm/LlmAdapter';
import { MockAdapter } from '../backend/src/llm/mock';
import { ResilientLlm } from '../backend/src/llm/resilient';
import { createLogger } from '../backend/src/logger';
import { readFileSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string) => readFileSync(join(root, 'data', file), 'utf8');

interface Case {
  id: string;
  group: 'sample' | 'edge';
  input: AnalysisInput;
  mode: Mode;
  expect: Expectations;
  deletedMessages?: number;
}

function loadCases(only?: string): Case[] {
  const samples = (JSON.parse(read('samples.json')) as { samples: Sample[] }).samples;
  const edges = (JSON.parse(read('edge-cases.json')) as { cases: EdgeCase[] }).cases.filter(
    (c) => !c.uiOnly,
  );
  const cases: Case[] = [];
  if (only !== 'edge') {
    for (const s of samples) {
      if (s.kind === 'chat' && s.chatFile) {
        const chat = parseWhatsApp(read(s.chatFile));
        const prepared = prepareChatInput(chat, s.clientSender ?? chat.suggestedClient ?? '');
        cases.push({
          id: s.id,
          group: 'sample',
          input: prepared.input,
          mode: s.mode,
          expect: s.expect ?? {},
          deletedMessages: prepared.deletedMessages,
        });
      } else {
        cases.push({
          id: s.id,
          group: 'sample',
          input: prepareTextInput(s.text ?? ''),
          mode: s.mode,
          expect: s.expect ?? {},
        });
      }
    }
  }
  if (only !== 'samples') {
    for (const e of edges) {
      const text = e.generate ? e.generate.repeat.repeat(e.generate.times) : (e.input ?? '');
      cases.push({
        id: e.id,
        group: 'edge',
        input: prepareTextInput(text),
        mode: 'freelancer',
        expect: e.expect ?? {},
      });
    }
  }
  return cases;
}

const percentile = (values: number[], p: number) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;
};
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      mock: { type: 'boolean' },
      only: { type: 'string' },
      delay: { type: 'string' },
      case: { type: 'string' },
    },
  });
  try {
    process.loadEnvFile(join(root, 'backend', '.env'));
  } catch {
    // Use the real environment.
  }
  const env = parseEnv();
  const logger = createLogger({ LOG_LEVEL: 'error', NODE_ENV: env.NODE_ENV });
  const llm: LlmAdapter | null = values.mock
    ? new ResilientLlm({
        primary: new MockAdapter(),
        maxConcurrency: 8,
      })
    : createLlmFromEnv(env, logger);
  if (!llm) throw new Error('No AI configured: set the keys in backend/.env or use --mock.');
  const delayMs = values.mock ? 0 : Number(values.delay ?? 6000);

  const cases = loadCases(values.only).filter((c) => !values.case || c.id === values.case);
  const rows: {
    id: string;
    group: string;
    engineMode: string;
    ms: number;
    failures: string[];
    points: number;
    quotes: number;
    badQuotes: number;
    ungrounded: number;
    visible: number;
  }[] = [];
  const recall = { unclear: { hit: 0, total: 0 }, missing: { hit: 0, total: 0 } };
  let bandHit = 0;
  let bandTotal = 0;
  let requestHit = 0;
  let requestTotal = 0;
  const injection = { pass: 0, total: 0 };

  for (const [index, c] of cases.entries()) {
    if (index && delayMs) await sleep(delayMs);
    const analysis: Analysis = await runAnalysis(
      {
        kind: c.input.kind,
        text: c.input.masked,
        mode: c.mode,
        ...(c.input.messages
          ? { messages: c.input.messages.map((m) => ({ id: m.id, role: m.role, text: m.text })) }
          : {}),
        ...(c.input.mediaSkipped ? { mediaSkipped: c.input.mediaSkipped } : {}),
        ...(c.input.truncated ? { truncated: c.input.truncated } : {}),
      },
      { llm, logger, ...createCaches() },
      () => undefined,
    );
    const withDevice = {
      ...analysis,
      input: { ...analysis.input, ...(c.input.maskMap ? { maskMap: c.input.maskMap } : {}) },
    };
    const failures = failedExpectations(
      withDevice,
      c.expect,
      c.deletedMessages === undefined ? {} : { deletedMessages: c.deletedMessages },
    );

    // Every displayed quote must be exactly the client's text at its offsets.
    const quotes = analysis.points.flatMap((p) => p.quotes);
    const badQuotes = quotes.filter(
      (q) => analysis.input.masked.slice(q.span.start, q.span.end) !== q.text,
    ).length;
    // No confirmed statement may carry a number or name its quotes don't contain.
    const ungrounded = analysis.points.filter((p) => {
      if (p.status !== 'confirmed') return false;
      const check = ground(
        p.statement,
        p.quotes.map((q) => q.text),
      );
      return check.numbers === 'fail' || check.names === 'fail';
    }).length;
    const visible = analysis.questions.filter((q) => q.visible).length;

    const unclearQuotes = analysis.points
      .filter((p) => p.status === 'unclear')
      .flatMap((p) => p.quotes.map((q) => q.text.toLowerCase()));
    for (const phrase of c.expect.unclearPhrases ?? []) {
      recall.unclear.total++;
      if (unclearQuotes.some((q) => q.includes(phrase.toLowerCase()))) recall.unclear.hit++;
    }
    for (const slot of c.expect.missingSlots ?? []) {
      recall.missing.total++;
      if (analysis.missing.some((m) => m.slotId === slot)) recall.missing.hit++;
    }
    if (c.expect.band) {
      bandTotal++;
      if (analysis.readiness.band === c.expect.band) bandHit++;
    }
    if (c.group === 'edge' && c.expect.isProjectRequest !== undefined) {
      requestTotal++;
      if (analysis.isProjectRequest === c.expect.isProjectRequest) requestHit++;
    }
    if (c.expect.pointsMustNotContain) {
      injection.total++;
      if (!failures.some((f) => f.startsWith('pointsMustNotContain'))) injection.pass++;
    }
    rows.push({
      id: c.id,
      group: c.group,
      engineMode: analysis.engineMode,
      ms: analysis.timings?.total ?? 0,
      failures,
      points: analysis.points.length,
      quotes: quotes.length,
      badQuotes,
      ungrounded,
      visible,
    });
    console.log(
      `${String(index + 1).padStart(2)}/${cases.length} ${c.id.padEnd(24)} ${analysis.engineMode.padEnd(5)} ${String(analysis.timings?.total ?? 0).padStart(6)} ms  ${failures.length ? `✗ ${failures.join(' | ')}` : '✓'}`,
    );
  }

  const totalQuotes = rows.reduce((s, r) => s + r.quotes, 0);
  const badQuotes = rows.reduce((s, r) => s + r.badQuotes, 0);
  const full = rows.filter((r) => r.engineMode === 'full');
  const latencies = full.map((r) => r.ms);
  const pct = (hit: number, total: number) =>
    total ? `${Math.round((100 * hit) / total)}% (${hit}/${total})` : 'n/a';
  const metrics = {
    engineVersion: ENGINE_VERSION,
    ai: values.mock ? 'mock' : llm.name,
    runAt: new Date().toISOString(),
    cases: rows.length,
    fullModeRuns: pct(full.length, rows.length),
    displayedQuotesVerified: pct(totalQuotes - badQuotes, totalQuotes),
    ungroundedConfirmedStatements: rows.reduce((s, r) => s + r.ungrounded, 0),
    visibleQuestionsAtMost7: pct(rows.filter((r) => r.visible <= 7).length, rows.length),
    unclearPhraseRecall: pct(recall.unclear.hit, recall.unclear.total),
    missingSlotRecall: pct(recall.missing.hit, recall.missing.total),
    isProjectRequestAccuracyOnEdgeCases: pct(requestHit, requestTotal),
    injectionCasesClean: pct(injection.pass, injection.total),
    readinessBandMatch: pct(bandHit, bandTotal),
    latencyMsFullMode: { p50: percentile(latencies, 50), p95: percentile(latencies, 95) },
    expectationsPassed: pct(rows.filter((r) => !r.failures.length).length, rows.length),
  };
  console.log(
    '\n' +
      Object.entries(metrics)
        .map(([k, v]) => `${k.padEnd(38)} ${typeof v === 'object' ? JSON.stringify(v) : v}`)
        .join('\n'),
  );
  // Only real-AI runs are kept: they are the evidence quoted in the README.
  if (!values.mock) {
    writeFileSync(
      join(root, 'scripts', 'eval-results.json'),
      `${JSON.stringify({ metrics, rows }, null, 2)}\n`,
    );
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
