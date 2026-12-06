/**
 * Tunes GAP_TAU, the similarity above which two reader interpretations count as "the same meaning".
 * Embeds the labelled pairs in data/clustering-calibration.json with the configured embedding model and
 * reports the threshold that best separates same-meaning from different-meaning pairs.
 *
 *   npm run calibrate        (needs GEMINI_API_KEY and EMBEDDING_MODEL in backend/.env)
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GeminiAdapter } from '../backend/src/llm/gemini';
import { extractNumbers, quantitiesDiffer } from '../shared/src/index';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
try {
  process.loadEnvFile(join(root, 'backend', '.env'));
} catch {
  // Use the real environment.
}

interface Pair {
  a: string;
  b: string;
  same: boolean;
}

async function main(): Promise<void> {
  const { GEMINI_API_KEY, EMBEDDING_MODEL } = process.env;
  if (!GEMINI_API_KEY || !EMBEDDING_MODEL) {
    console.error('Set GEMINI_API_KEY and EMBEDDING_MODEL in backend/.env first.');
    process.exit(1);
  }
  const pairs = (
    JSON.parse(readFileSync(join(root, 'data', 'clustering-calibration.json'), 'utf8')) as {
      pairs: Pair[];
    }
  ).pairs;
  const adapter = new GeminiAdapter({
    apiKey: GEMINI_API_KEY,
    models: { extract: '', reader: '', embedding: EMBEDDING_MODEL },
  });
  const texts = [...new Set(pairs.flatMap((pair) => [pair.a, pair.b]))];
  const vectors = await adapter.embed({ texts, timeoutMs: 30_000 });
  const vectorOf = new Map(texts.map((text, index) => [text, vectors[index]!]));
  const scored = pairs.map((pair) => {
    const a = vectorOf.get(pair.a)!;
    const b = vectorOf.get(pair.b)!;
    return { ...pair, similarity: a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0) };
  });

  console.log(`Embedding model: ${EMBEDDING_MODEL}\n`);
  for (const pair of [...scored].sort((x, y) => y.similarity - x.similarity)) {
    console.log(
      `${pair.similarity.toFixed(3)}  ${pair.same ? 'same     ' : 'different'}  "${pair.a}" / "${pair.b}"`,
    );
  }

  // Sweep thresholds; prefer the highest accuracy, then the widest gap to the nearest pair.
  let best = { tau: 0, accuracy: 0, margin: 0 };
  for (let tau = 0.5; tau <= 0.999; tau += 0.001) {
    const correct = scored.filter((pair) => pair.similarity >= tau === pair.same).length;
    const accuracy = correct / scored.length;
    const margin = Math.min(...scored.map((pair) => Math.abs(pair.similarity - tau)));
    if (accuracy > best.accuracy || (accuracy === best.accuracy && margin > best.margin)) {
      best = { tau, accuracy, margin };
    }
  }
  console.log(
    `\nBest GAP_TAU = ${best.tau.toFixed(3)} · accuracy ${(best.accuracy * 100).toFixed(0)}% (${Math.round(best.accuracy * scored.length)} of ${scored.length} pairs) · margin ${best.margin.toFixed(3)}`,
  );
  // The engine also treats different numbers or time units as different readings.
  const withRule = scored.filter((pair) => {
    const same =
      !quantitiesDiffer(pair.a, pair.b, (value) => extractNumbers(value)) &&
      pair.similarity >= best.tau;
    return same === pair.same;
  }).length;
  console.log(
    `With the numbers/time-units rule at that threshold: ${withRule} of ${scored.length} pairs correct.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
