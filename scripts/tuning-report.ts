/**
 * Which flags people mark "Not useful" most, from the public Trust report: the first candidates for tuning
 * (a lexicon term to narrow, a risk rule to soften). Counts only; no request text is ever collected.
 *
 *   npm run tuning-report                      the live API
 *   TRUST_API_URL=http://localhost:8787 npm run tuning-report
 */
import { coachingFor, lexicon, TrustResponseSchema } from '../shared/src/index';

const url = (process.env.TRUST_API_URL ?? 'https://briefready-api-yfua.onrender.com').replace(
  /\/+$/,
  '',
);

async function main(): Promise<void> {
  const response = await fetch(`${url}/api/trust`, { signal: AbortSignal.timeout(90_000) });
  if (!response.ok) throw new Error(`The Trust report answered ${response.status}`);
  const { feedback, runs } = TrustResponseSchema.parse(await response.json());
  const total = feedback.reduce((sum, f) => sum + f.count, 0);
  console.log(`"Not useful" marks: ${total}\n`);
  if (!total) console.log('Nothing marked yet.');
  for (const f of feedback) {
    const term = f.lexiconTermId
      ? lexicon.loadedWords.find((word) => word.id === f.lexiconTermId)
      : undefined;
    const what = term
      ? `loaded word "${term.id}" (${term.terms.slice(0, 4).join(', ')})`
      : coachingFor(f.flagType).title;
    console.log(
      `${String(f.count).padStart(5)}  ${((100 * f.count) / total).toFixed(0).padStart(3)}%  ${what}`,
    );
  }
  const latest = runs[0];
  if (latest) {
    const below = latest.metrics.filter((m) => !m.pass && !m.informational).map((m) => m.label);
    console.log(
      `\nLatest eval (${latest.at.slice(0, 10)}): ${below.length ? `below target: ${below.join('; ')}` : 'every target met'}.`,
    );
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
