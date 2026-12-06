/**
 * Runs the engine from the command line and prints a readable summary.
 *
 *   npm run analyze -- --sample modern-website        full engine (real AI from backend/.env)
 *   npm run analyze -- --text "…" --mock               full engine with the mock AI (no key needed)
 *   npm run analyze:rules -- --text "Build a modern website quickly"
 *   npm run analyze:rules -- --sample bakery-hinglish [--brief] [--json]
 *   npm run analyze:rules -- --all
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  getProjectType,
  parseWhatsApp,
  prepareChatInput,
  prepareTextInput,
  rulesPipeline,
  unmask,
  type Analysis,
  type AnalysisInput,
  type Mode,
} from '../shared/src/index';
import { composeBrief, toPlainText, type AnalyzeEvent } from '../shared/src/index';
import { createCaches } from '../backend/src/cache';
import { runAnalysis } from '../backend/src/engine/orchestrator';
import { parseEnv } from '../backend/src/env';
import { createLlmFromEnv } from '../backend/src/llm';
import { MockAdapter } from '../backend/src/llm/mock';
import { ResilientLlm } from '../backend/src/llm/resilient';
import { createLogger } from '../backend/src/logger';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

interface Sample {
  id: string;
  title: string;
  mode: Mode;
  kind: 'text' | 'chat';
  text?: string;
  chatFile?: string;
  clientSender?: string;
}

function loadSamples(): Sample[] {
  return (
    JSON.parse(readFileSync(join(root, 'data', 'samples.json'), 'utf8')) as { samples: Sample[] }
  ).samples;
}

export function inputForSample(sample: Sample): AnalysisInput {
  if (sample.kind === 'chat' && sample.chatFile) {
    const chat = parseWhatsApp(readFileSync(join(root, 'data', sample.chatFile), 'utf8'));
    return prepareChatInput(chat, sample.clientSender ?? chat.suggestedClient ?? '').input;
  }
  return prepareTextInput(sample.text ?? '');
}

const BAND: Record<Analysis['readiness']['band'], string> = {
  not_ready: 'Not ready to quote',
  almost: 'Almost there',
  ready: 'Ready to quote',
  not_applicable: 'Not a project request',
};

function show(analysis: Analysis, heading: string): void {
  const u = (text: string) => unmask(text, analysis.input.maskMap);
  const types = analysis.projectTypes
    .map((type) => `${getProjectType(type.id).label} (${Math.round(type.confidence * 100)}%)`)
    .join(' + ');
  const score = analysis.readiness.score === null ? '–' : String(analysis.readiness.score);
  console.log(`\n━━ ${heading} ━━`);
  const ms = analysis.timings?.total ?? analysis.timings?.rules ?? '?';
  console.log(
    `Type: ${types} · Readiness: ${score} (${BAND[analysis.readiness.band]}) · ${analysis.engineMode} mode · ${ms} ms`,
  );
  for (const notice of analysis.notices) console.log(`Notice [${notice.kind}]: ${notice.message}`);

  const pile = (status: string, mark: string) => {
    const points = analysis.points.filter((point) => point.status === status);
    console.log(`\n${status.toUpperCase()} (${points.length})`);
    for (const point of points) {
      const readings = point.ambiguity
        ? `  [${point.ambiguity.method === 'lexicon' ? 'Common readings' : 'Readings'}: ${point.ambiguity.readings
            .map((r) => (r.count ? `${r.text} (${r.count})` : r.text))
            .join(' · ')}]`
        : '';
      const flags = point.flags.length ? `  {${point.flags.join(', ')}}` : '';
      console.log(
        `  ${mark} ${u(point.statement)}  ← “${u(point.quotes[0]?.text ?? '')}” [${point.slotId}]${flags}${readings}`,
      );
    }
  };
  pile('confirmed', '✓');
  pile('unclear', '?');
  pile('assumption', '~');

  const core = analysis.missing.filter((item) => item.tier === 'core');
  console.log(
    `\nMISSING (${core.length} core, ${analysis.missing.length - core.length} also worth asking)`,
  );
  console.log(`  ${core.map((item) => `${item.label} [${item.slotId}]`).join(' · ')}`);

  const visible = analysis.questions.filter((q) => q.visible);
  console.log(
    `\nQUESTIONS (${visible.length} shown, ${analysis.questions.length - visible.length} more)`,
  );
  for (const q of visible) {
    console.log(
      `  ${q.rank}. ${u(q.text)}  [${q.source.type}/${q.slotId}, ${q.impact}]${q.options.length ? `  → ${q.options.join(' / ')}` : ''}`,
    );
  }

  const aids = analysis.aids;
  console.log('\nAIDS');
  console.log(`  Loaded words: ${aids.loadedWords.map((w) => u(w.term)).join(', ') || '—'}`);
  console.log(`  Like X: ${aids.likeRefs.map((ref) => ref.reference).join(', ') || '—'}`);
  console.log(
    `  Included or not: ${
      aids.inclusions
        .filter((i) => i.state !== 'not_mentioned')
        .map((i) => `${i.itemId}=${i.state}`)
        .join(', ') || '— (nothing mentioned)'
    }`,
  );
  console.log(
    `  Contradictions: ${aids.contradictions.map((c) => `${c.slotId}: ${u(c.note)}`).join(' | ') || '—'}`,
  );
  console.log(`  Risks: ${aids.risks.map((r) => `${r.kind}(${r.severity})`).join(', ') || '—'}`);
  console.log(
    `  Readiness drivers: ${analysis.readiness.drivers.map((d) => `+${d.gain} ${d.label}`).join(' | ') || '—'}`,
  );
  if (analysis.sitemap) {
    const pages = [analysis.sitemap, ...analysis.sitemap.children].map((n) =>
      n.status === 'confirmed' ? n.label : `(${n.label}?)`,
    );
    console.log(`  Sitemap: ${pages.join(' · ')}`);
  }
  console.log(
    `  Materials: ${analysis.materials.map((m) => `${m.label} [${m.state}]`).join(' · ') || '—'}`,
  );
}

/** The full engine (AI + verification + derivation), exactly as the API runs it. */
async function runFull(input: AnalysisInput, mode: Mode, mock: boolean): Promise<Analysis> {
  try {
    process.loadEnvFile(join(root, 'backend', '.env'));
  } catch {
    // Use the real environment.
  }
  const env = parseEnv();
  const logger = createLogger({ LOG_LEVEL: 'warn', NODE_ENV: env.NODE_ENV });
  const llm = mock
    ? new ResilientLlm({
        primary: new MockAdapter(),
        maxConcurrency: 8,
      })
    : createLlmFromEnv(env, logger);
  if (!llm) console.warn('No AI key configured: this will be a quick-mode (rules) result.');
  const events: AnalyzeEvent[] = [];
  const analysis = await runAnalysis(
    {
      kind: input.kind,
      text: input.masked,
      mode,
      ...(input.messages
        ? { messages: input.messages.map((m) => ({ id: m.id, role: m.role, text: m.text })) }
        : {}),
      ...(input.mediaSkipped ? { mediaSkipped: input.mediaSkipped } : {}),
      ...(input.truncated ? { truncated: input.truncated } : {}),
    },
    { llm, logger, ...createCaches() },
    (event) => events.push(event),
  );
  const failed = events
    .filter((e) => e.type === 'stage' && e.status === 'failed')
    .map((e) => (e.type === 'stage' ? e.stage : ''));
  if (failed.length) console.warn(`Stages that fell back: ${failed.join(', ')}`);
  // The device keeps the original text and mask map; put them back for display.
  return {
    ...analysis,
    input: {
      ...analysis.input,
      ...(input.raw ? { raw: input.raw } : {}),
      ...(input.maskMap ? { maskMap: input.maskMap } : {}),
    },
  };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      text: { type: 'string' },
      sample: { type: 'string' },
      all: { type: 'boolean' },
      brief: { type: 'boolean' },
      json: { type: 'boolean' },
      rules: { type: 'boolean' },
      mock: { type: 'boolean' },
      mode: { type: 'string' },
    },
  });
  const runs: { heading: string; input: AnalysisInput; mode: Mode }[] = [];
  if (values.text) {
    runs.push({
      heading: 'Your text',
      input: prepareTextInput(values.text),
      mode: values.mode === 'client' ? 'client' : 'freelancer',
    });
  } else {
    const samples = loadSamples();
    const chosen = values.all ? samples : samples.filter((s) => s.id === values.sample);
    if (!chosen.length) {
      console.error(
        `Use --text "…", --sample <id> or --all. Sample ids: ${samples.map((s) => s.id).join(', ')}`,
      );
      process.exit(1);
    }
    for (const sample of chosen) {
      runs.push({
        heading: `${sample.id} · ${sample.title}`,
        input: inputForSample(sample),
        mode: sample.mode,
      });
    }
  }
  for (const run of runs) {
    const analysis = values.rules
      ? rulesPipeline(run.input, { mode: run.mode })
      : await runFull(run.input, run.mode, Boolean(values.mock));
    if (values.json) {
      console.log(JSON.stringify(analysis, null, 2));
      continue;
    }
    show(analysis, run.heading);
    if (values.brief) {
      console.log('\n──── Brief (plain text) ────');
      console.log(toPlainText(composeBrief(analysis, { unmask: true })));
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
