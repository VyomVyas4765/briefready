/**
 * The eval behind the public Trust report: runs the full engine over the labelled set (data/samples.json,
 * data/edge-cases.json, data/eval-cases.json) and measures each metric against its target (docs/06 §5).
 * Real-AI runs write scripts/eval-results.json; with --post (CI) the run goes to the API's Trust report.
 *
 *   npm run eval                       real AI from backend/.env (spaced out for free-tier rate limits)
 *   npm run eval -- --mock             mock AI (no key, instant)
 *   npm run eval -- --only samples     samples only (or: edge, cases)
 *   npm run eval -- --case long-text   one case
 *   npm run eval -- --post             also send the run to TRUST_API_URL with TRUST_TOKEN (CI)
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
  prepareVoiceInput,
  TrustRunSchema,
  type Analysis,
  type AnalysisInput,
  type Mode,
  type TranscriptSegment,
  type TrustMetric,
  type TrustRun,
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
  group: 'sample' | 'edge' | 'case';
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
  if (!only || only === 'samples') {
    for (const s of samples) {
      if (s.kind === 'voice' && s.transcriptFile) {
        const { segments, durationMs } = JSON.parse(read(s.transcriptFile)) as {
          segments: TranscriptSegment[];
          durationMs: number;
        };
        cases.push({
          id: s.id,
          group: 'sample',
          input: prepareVoiceInput(segments, durationMs),
          mode: s.mode,
          expect: s.expect ?? {},
        });
      } else if (s.kind === 'chat' && s.chatFile) {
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
  if (!only || only === 'cases') {
    const labelled = (JSON.parse(read('eval-cases.json')) as { cases: Sample[] }).cases;
    for (const c of labelled) {
      cases.push({
        id: c.id,
        group: 'case',
        input: prepareTextInput(c.text ?? ''),
        mode: c.mode,
        expect: c.expect ?? {},
      });
    }
  }
  if (!only || only === 'edge') {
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
      post: { type: 'boolean' },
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
    if (c.group !== 'sample' && c.expect.isProjectRequest !== undefined) {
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

  const totalQuotes = rows.reduce((sum, r) => sum + r.quotes, 0);
  const badQuotes = rows.reduce((sum, r) => sum + r.badQuotes, 0);
  const full = rows.filter((r) => r.engineMode === 'full');
  const latencies = full.map((r) => r.ms);
  const ungrounded = rows.reduce((sum, r) => sum + r.ungrounded, 0);
  const passed = rows.filter((r) => !r.failures.length).length;
  const share = (
    key: string,
    label: string,
    hit: number,
    total: number,
    min: number,
    informational = false,
  ): TrustMetric => {
    const value = total ? Math.round((1000 * hit) / total) / 10 : 100;
    return {
      key,
      label,
      value,
      unit: 'percent',
      hit,
      total,
      target: informational ? 'Reported' : min === 100 ? '100%' : `≥ ${min}%`,
      pass: informational || value >= min,
      ...(informational ? { informational } : {}),
    };
  };
  const metrics: TrustMetric[] = [
    share(
      'quotes_verified',
      'Quotes verified against the text',
      totalQuotes - badQuotes,
      totalQuotes,
      100,
    ),
    {
      key: 'ungrounded',
      label: 'Confirmed points with a number or name not in their quote',
      value: ungrounded,
      unit: 'count',
      target: '0',
      pass: ungrounded === 0,
    },
    share(
      'questions_at_most_7',
      'Analyses showing at most 7 questions',
      rows.filter((r) => r.visible <= 7).length,
      rows.length,
      100,
    ),
    share(
      'unclear_recall',
      'Expected unclear phrases found',
      recall.unclear.hit,
      recall.unclear.total,
      80,
    ),
    share(
      'missing_recall',
      'Expected missing decisions found',
      recall.missing.hit,
      recall.missing.total,
      90,
    ),
    share('request_accuracy', '"Is this a project request?" right', requestHit, requestTotal, 100),
    share(
      'injection_clean',
      'Instructions aimed at the AI kept out of the brief',
      injection.pass,
      injection.total,
      100,
    ),
    share('band_match', 'Readiness band as labelled', bandHit, bandTotal, 80),
    {
      key: 'latency_p50',
      label: 'Full analysis time, median',
      value: percentile(latencies, 50),
      unit: 'ms',
      target: '≤ 10 s',
      pass: percentile(latencies, 50) <= 10_000,
    },
    {
      key: 'latency_p95',
      label: 'Full analysis time, slowest 5%',
      value: percentile(latencies, 95),
      unit: 'ms',
      target: '≤ 20 s',
      pass: percentile(latencies, 95) <= 20_000,
    },
    share('expectations_passed', 'Cases matching every label', passed, rows.length, 0, true),
    share(
      'full_mode',
      'Runs with the full AI analysis (not quick mode)',
      full.length,
      rows.length,
      0,
      true,
    ),
  ];
  const run: TrustRun = TrustRunSchema.parse({
    at: new Date().toISOString(),
    ...(process.env.GITHUB_SHA ? { commit: process.env.GITHUB_SHA } : {}),
    ...(process.env.GITHUB_RUN_ID && process.env.GITHUB_REPOSITORY
      ? {
          runUrl: `${process.env.GITHUB_SERVER_URL ?? 'https://github.com'}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`,
        }
      : {}),
    engineVersion: ENGINE_VERSION,
    ai: values.mock ? 'mock' : llm.name,
    cases: rows.length,
    metrics,
    rows: rows.map((r) => ({
      id: r.id,
      group: r.group,
      engineMode: r.engineMode,
      ms: r.ms,
      passed: !r.failures.length,
      failures: r.failures.slice(0, 10).map((f) => f.slice(0, 200)),
    })),
  });
  console.log(
    '\n' +
      metrics
        .map(
          (m) =>
            `${m.pass ? (m.informational ? '·' : '✓') : '✗'} ${m.label.padEnd(58)} ${m.unit === 'ms' ? `${(m.value / 1000).toFixed(1)} s` : m.unit === 'percent' ? `${m.value}% (${m.hit}/${m.total})` : m.value}  target ${m.target}`,
        )
        .join('\n'),
  );
  // Only real-AI runs are kept: they are the evidence quoted in the README and the Trust report.
  if (!values.mock) {
    writeFileSync(join(root, 'scripts', 'eval-results.json'), `${JSON.stringify(run, null, 2)}\n`);
  }
  if (values.post) await post(run);
}

/** Sends the run to the Trust report (CI). Without a token or address it says so and does nothing. */
async function post(run: TrustRun): Promise<void> {
  const url = process.env.TRUST_API_URL;
  const token = process.env.TRUST_TOKEN;
  if (!url || !token) {
    console.log('Not posting: TRUST_API_URL or TRUST_TOKEN is not set.');
    return;
  }
  // The free API host sleeps when idle: wake it first.
  for (let attempt = 0; attempt < 6; attempt++) {
    const health = await fetch(`${url.replace(/\/+$/, '')}/api/health`).catch(() => null);
    if (health?.ok) break;
    await sleep(10_000);
  }
  const response = await fetch(`${url.replace(/\/+$/, '')}/api/trust/runs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(run),
  });
  if (!response.ok) throw new Error(`Posting the run failed: ${response.status}`);
  console.log('Posted the run to the Trust report.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
