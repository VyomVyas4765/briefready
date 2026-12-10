/**
 * Precomputes the sample analyses with the full engine (AI + verification + derivation, exactly as the API
 * runs it) and writes them as static JSON the web app loads instantly: frontend/public/samples/<id>.json plus
 * an index.json. Run it again whenever ENGINE_VERSION changes.
 *
 *   npm run precompute              all samples (needs the AI keys in backend/.env)
 *   npm run precompute -- --mock    stand-in AI, for development without keys
 *   npm run precompute -- --rederive  keep each sample's AI reading, re-run only the deterministic steps
 *                                     (questions, Missing, aids, readiness) with the current code; no AI calls
 *
 * A sample whose run fell back to quick mode is not written (the old file is kept), so a bad network day
 * can't replace a full sample with a weaker one.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  AnalysisSchema,
  deriveAll,
  ENGINE_VERSION,
  parseWhatsApp,
  prepareChatInput,
  prepareTextInput,
  prepareVoiceInput,
  withLocalInput,
  type TranscriptSegment,
  type Analysis,
  type AnalysisInput,
  type Mode,
} from '../shared/src/index';
import { createCaches } from '../backend/src/cache';
import { runAnalysis } from '../backend/src/engine/orchestrator';
import { parseEnv } from '../backend/src/env';
import { createLlmFromEnv } from '../backend/src/llm';
import { MockAdapter } from '../backend/src/llm/mock';
import { ResilientLlm } from '../backend/src/llm/resilient';
import { createLogger } from '../backend/src/logger';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'frontend', 'public', 'samples');

interface Sample {
  id: string;
  title: string;
  chipLabel?: string;
  featured?: boolean;
  mode: Mode;
  kind: 'text' | 'chat' | 'voice';
  tags?: string[];
  text?: string;
  chatFile?: string;
  /** Voice notes: the transcript (data/), made once from the audio in frontend/public/samples/. */
  transcriptFile?: string;
  clientSender?: string;
}

const SAMPLE_NOTICE = {
  id: 'notice-sample',
  kind: 'sample' as const,
  message: 'This is a sample request, analysed ahead of time so it opens instantly.',
};

const transcriptOf = (sample: Sample) =>
  JSON.parse(readFileSync(join(root, 'data', sample.transcriptFile!), 'utf8')) as {
    durationMs: number;
    segments: TranscriptSegment[];
  };

function inputFor(sample: Sample): AnalysisInput {
  if (sample.kind === 'voice' && sample.transcriptFile) {
    const { segments, durationMs } = transcriptOf(sample);
    return prepareVoiceInput(segments, durationMs);
  }
  if (sample.kind === 'chat' && sample.chatFile) {
    const chat = parseWhatsApp(readFileSync(join(root, 'data', sample.chatFile), 'utf8'));
    return prepareChatInput(chat, sample.clientSender ?? chat.suggestedClient ?? '').input;
  }
  return prepareTextInput(sample.text ?? '');
}

/** What a sample card quotes: the request, or for a chat the client's own words (their longest early message). */
function excerptFor(sample: Sample): string {
  if (sample.kind === 'voice' && sample.transcriptFile) {
    return transcriptOf(sample)
      .segments.map((s) => s.text)
      .join(' ')
      .slice(0, 160);
  }
  if (sample.kind === 'chat' && sample.chatFile) {
    const chat = parseWhatsApp(readFileSync(join(root, 'data', sample.chatFile), 'utf8'));
    const client = sample.clientSender ?? chat.suggestedClient;
    const early = chat.messages
      .filter((m) => m.sender === client && !m.media && m.text)
      .slice(0, 6);
    return early
      .reduce((best, m) => (m.text.length > best.length ? m.text : best), '')
      .slice(0, 160);
  }
  return (sample.text ?? '').slice(0, 160);
}

/** The index lists every sample (for the Home chips and the Examples page), whether or not it was rewritten. */
function writeIndex(samples: Sample[]): void {
  const index = samples.map((sample) => ({
    id: sample.id,
    title: sample.title,
    chipLabel: sample.chipLabel ?? sample.title,
    featured: Boolean(sample.featured),
    mode: sample.mode,
    kind: sample.kind,
    tags: sample.tags ?? [],
    excerpt: excerptFor(sample),
  }));
  writeFileSync(
    join(OUT, 'index.json'),
    `${JSON.stringify({ engineVersion: ENGINE_VERSION, samples: index }, null, 2)}\n`,
  );
}

const readSamples = () =>
  (JSON.parse(readFileSync(join(root, 'data', 'samples.json'), 'utf8')) as { samples: Sample[] })
    .samples;

/** Re-runs derivation on the saved samples (after a change to derivation code, not to the AI stages). */
function rederive(only?: string): void {
  const index = JSON.parse(readFileSync(join(OUT, 'index.json'), 'utf8')) as {
    samples: { id: string }[];
  };
  for (const { id } of index.samples) {
    if (only && id !== only) continue;
    const file = join(OUT, `${id}.json`);
    const before = AnalysisSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
    const after = AnalysisSchema.parse({ ...deriveAll(before), updatedAt: before.updatedAt });
    writeFileSync(file, `${JSON.stringify(after)}\n`);
    const changed = (['questions', 'missing', 'aids', 'readiness', 'checklist', 'notices'] as const)
      .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
      .join(', ');
    console.log(`✓ ${id}: ${changed || 'no change'}`);
  }
  writeIndex(readSamples());
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { mock: { type: 'boolean' }, only: { type: 'string' }, rederive: { type: 'boolean' } },
  });
  if (values.rederive) return rederive(values.only);
  try {
    process.loadEnvFile(join(root, 'backend', '.env'));
  } catch {
    // Use the real environment.
  }
  const env = parseEnv();
  const logger = createLogger({ LOG_LEVEL: 'warn', NODE_ENV: env.NODE_ENV });
  const llm = values.mock
    ? new ResilientLlm({ primary: new MockAdapter(), maxConcurrency: 8 })
    : createLlmFromEnv(env, logger);
  if (!llm) throw new Error('No AI key configured. Add keys to backend/.env, or use --mock.');

  const samples = readSamples();
  mkdirSync(OUT, { recursive: true });
  const caches = createCaches();
  let written = 0;
  for (const sample of samples) {
    if (values.only && sample.id !== values.only) continue;
    const input = inputFor(sample);
    const started = Date.now();
    const result = await runAnalysis(
      {
        kind: input.kind,
        text: input.masked,
        mode: sample.mode,
        ...(input.messages
          ? { messages: input.messages.map((m) => ({ id: m.id, role: m.role, text: m.text })) }
          : {}),
        ...(input.mediaSkipped ? { mediaSkipped: input.mediaSkipped } : {}),
        ...(input.truncated ? { truncated: input.truncated } : {}),
      },
      { llm, logger, ...caches },
      () => undefined,
    );
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    if (result.engineMode !== 'full') {
      console.warn(
        `✗ ${sample.id}: fell back to quick mode (${seconds}s); kept the previous file.`,
      );
      continue;
    }
    // Samples are fictional, so the original text and mask map can ship with them (they unmask on screen).
    const analysis: Analysis = AnalysisSchema.parse({
      ...result,
      id: `sample-${sample.id}`,
      isSample: true,
      // Voice notes also keep each message's moment in the recording.
      input: withLocalInput(result as Analysis, input).input,
      notices: [SAMPLE_NOTICE, ...result.notices.filter((n) => n.kind !== 'sample')],
    });
    writeFileSync(join(OUT, `${sample.id}.json`), `${JSON.stringify(analysis)}\n`);
    written++;
    console.log(`✓ ${sample.id} (${seconds}s)`);
  }

  writeIndex(samples);
  console.log(
    `\n${written} sample(s) written to frontend/public/samples (engine ${ENGINE_VERSION}).`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
