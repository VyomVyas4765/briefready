/**
 * Stages 6–7: the Expectation Gap Simulator. Four independent readers interpret each vague phrase; their
 * answers are embedded and clustered by meaning. Two or more clusters make the phrase Unclear.
 */
import { createHash } from 'node:crypto';
import {
  ENGINE,
  ReaderOutputSchema,
  type VagueCategory,
  applyAmbiguities,
  blockedSpans,
  buildAmbiguity,
  clientScopes,
  compileLexicon,
  extractNumbers,
  lexicalSimilarity,
  quantitiesDiffer,
  lexiconAmbiguityFor,
  selectGapPhrases,
  type Ambiguity,
  type AnalysisInput,
  type GapPhrase,
  type Highlight,
  type Point,
  type Span,
} from '@briefready/shared';
import type { LRUCache } from 'lru-cache';
import type { LlmAdapter } from '../llm/LlmAdapter';
import { clientText } from './input';
import { READER_SCHEMA, buildReaderPrompt } from './prompts';

export interface GapResult {
  points: Point[];
  agreedPhrases: { phrase: string; reading: string }[];
  phrases: number;
  /** How many of the 4 readers answered. */
  readersAnswered: number;
  /** How the readings were grouped. */
  method: 'embedding' | 'lexical' | 'lexicon' | 'none';
  readerUsage: { inputTokens: number; outputTokens: number };
}

function trimWords(text: string, max = 10): string {
  return text.trim().split(/\s+/).slice(0, max).join(' ');
}

export async function runGapSimulator(args: {
  llm: LlmAdapter;
  input: AnalysisInput;
  highlights: readonly Highlight[];
  points: readonly Point[];
  extraPhrases: readonly {
    phrase: string;
    span: Span;
    slotId?: string;
    category?: VagueCategory;
  }[];
  embeddingCache: LRUCache<string, number[]>;
  timeouts: { reader: number; embed: number };
  signal?: AbortSignal;
}): Promise<GapResult> {
  const lex = compileLexicon();
  const text = args.input.masked;
  const scopes = clientScopes(args.input);
  const phrases = selectGapPhrases({
    text,
    scopes,
    highlights: args.highlights,
    blocked: blockedSpans(text, scopes, lex),
    lex,
    extra: args.extraPhrases,
  });
  const usage = { inputTokens: 0, outputTokens: 0 };
  if (!phrases.length) {
    return {
      points: [...args.points],
      agreedPhrases: [],
      phrases: 0,
      readersAnswered: 0,
      method: 'none',
      readerUsage: usage,
    };
  }

  // Four readers in parallel, same prompt (we measure the model's own spread of plausible readings).
  const prompt = buildReaderPrompt(clientText(args.input), phrases);
  const settled = await Promise.allSettled(
    Array.from({ length: ENGINE.GAP_READERS }, () =>
      args.llm.generateJson({
        role: 'reader',
        system: prompt.system,
        user: prompt.user,
        schema: READER_SCHEMA,
        schemaName: 'readings',
        temperature: 1,
        topP: 0.95,
        maxOutputTokens: 1024,
        timeoutMs: args.timeouts.reader,
        ...(args.signal ? { signal: args.signal } : {}),
      }),
    ),
  );
  const ids = new Set(phrases.map((phrase) => phrase.id));
  const readings: Map<string, string>[] = [];
  for (const result of settled) {
    if (result.status !== 'fulfilled') continue;
    usage.inputTokens += result.value.usage?.inputTokens ?? 0;
    usage.outputTokens += result.value.usage?.outputTokens ?? 0;
    const parsed = ReaderOutputSchema.safeParse(result.value.data);
    if (!parsed.success) continue;
    const byPhrase = new Map<string, string>();
    for (const reading of parsed.data.readings) {
      const interpretation = trimWords(reading.interpretation);
      if (ids.has(reading.phraseId) && interpretation)
        byPhrase.set(reading.phraseId, interpretation);
    }
    if (byPhrase.size) readings.push(byPhrase);
  }
  const readersAnswered = readings.length;

  // Fewer than 2 readers: fall back to the lexicon's common readings.
  const lexiconFallback = (phrase: GapPhrase) => ({
    phrase,
    ambiguity: lexiconAmbiguityFor(phrase, lex),
  });
  if (readersAnswered < 2) {
    const applied = applyAmbiguities({
      text,
      points: [...args.points],
      results: phrases.map(lexiconFallback),
      lex,
      ...(args.input.messages ? { messages: args.input.messages } : {}),
    });
    return {
      ...applied,
      phrases: phrases.length,
      readersAnswered,
      method: 'lexicon',
      readerUsage: usage,
    };
  }

  // Embed every distinct interpretation once (cached), then cluster per phrase.
  const interpretationsOf = (phrase: GapPhrase) =>
    readings
      .map((byPhrase) => byPhrase.get(phrase.id))
      .filter((value): value is string => Boolean(value));
  const distinct = [...new Set(phrases.flatMap(interpretationsOf))];
  const vectors = new Map<string, number[]>();
  let method: GapResult['method'] = 'embedding';
  const model = args.llm.embeddingModel;
  const keyOf = (value: string) => createHash('sha256').update(`${model}\n${value}`).digest('hex');
  const missing = distinct.filter((value) => {
    const cached = model ? args.embeddingCache.get(keyOf(value)) : undefined;
    if (cached) vectors.set(value, cached);
    return !cached;
  });
  if (!model) method = 'lexical';
  else if (missing.length) {
    try {
      const embedded = await args.llm.embed({
        texts: missing,
        timeoutMs: args.timeouts.embed,
        ...(args.signal ? { signal: args.signal } : {}),
      });
      missing.forEach((value, index) => {
        const vector = embedded[index];
        if (vector) {
          vectors.set(value, vector);
          args.embeddingCache.set(keyOf(value), vector);
        }
      });
    } catch {
      method = 'lexical';
    }
  }

  const results: { phrase: GapPhrase; ambiguity: Ambiguity }[] = phrases.map((phrase) => {
    const interpretations = interpretationsOf(phrase);
    if (interpretations.length < 2) return lexiconFallback(phrase);
    const base =
      method === 'embedding'
        ? (i: number, j: number) => {
            const a = vectors.get(interpretations[i]!);
            const b = vectors.get(interpretations[j]!);
            if (!a || !b)
              return lexicalSimilarity(interpretations[i]!, interpretations[j]!, lex.stopwords);
            return a.reduce((sum, value, k) => sum + value * (b[k] ?? 0), 0);
          }
        : (i: number, j: number) =>
            lexicalSimilarity(interpretations[i]!, interpretations[j]!, lex.stopwords);
    // Different numbers or time units ("a week" / "a month") are never the same reading.
    const similarity = (i: number, j: number) =>
      quantitiesDiffer(interpretations[i]!, interpretations[j]!, (value) => extractNumbers(value))
        ? 0
        : base(i, j);
    return {
      phrase,
      ambiguity: buildAmbiguity({
        phrase: phrase.phrase,
        interpretations,
        similarity,
        method: method === 'embedding' ? 'embedding' : 'lexical',
      }),
    };
  });
  const applied = applyAmbiguities({
    text,
    points: [...args.points],
    results,
    lex,
    ...(args.input.messages ? { messages: args.input.messages } : {}),
  });
  return { ...applied, phrases: phrases.length, readersAnswered, method, readerUsage: usage };
}
