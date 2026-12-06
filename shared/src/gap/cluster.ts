/**
 * Expectation Gap Simulator maths (pure; embeddings are passed in). Readers' interpretations of a phrase are
 * clustered by meaning; more than one cluster means the phrase can be read different ways.
 */
import { ENGINE } from '../config';
import type { Ambiguity, Reading } from '../types';
import { capitalize, contentWords } from '../text/terms';

export type Similarity = (i: number, j: number) => number;

/**
 * Average-link agglomerative clustering: repeatedly merge the two clusters with the highest average
 * pairwise similarity, while that average is at least tau. Returns clusters of indices.
 */
export function clusterIndices(count: number, similarity: Similarity, tau: number): number[][] {
  let clusters = Array.from({ length: count }, (_, i) => [i]);
  for (;;) {
    let best: { a: number; b: number; score: number } | undefined;
    for (let a = 0; a < clusters.length; a++) {
      for (let b = a + 1; b < clusters.length; b++) {
        let total = 0;
        for (const i of clusters[a]!) for (const j of clusters[b]!) total += similarity(i, j);
        const score = total / (clusters[a]!.length * clusters[b]!.length);
        if (score >= tau && (!best || score > best.score)) best = { a, b, score };
      }
    }
    if (!best) break;
    const merged = [...clusters[best.a]!, ...clusters[best.b]!];
    clusters = clusters.filter((_, index) => index !== best.a && index !== best.b);
    clusters.push(merged);
  }
  return clusters.sort((x, y) => y.length - x.length || Math.min(...x) - Math.min(...y));
}

/** Shannon entropy of the cluster sizes (nats), and normalised by ln(N) for N ≥ 2 interpretations. */
export function entropy(sizes: readonly number[]): { entropy: number; normalized: number } {
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (total < 2) return { entropy: 0, normalized: 0 };
  let h = 0;
  for (const size of sizes) {
    if (size > 0) {
      const p = size / total;
      h -= p * Math.log(p);
    }
  }
  return { entropy: h, normalized: Math.min(1, h / Math.log(total)) };
}

export function severityOf(clusters: number, normalizedEntropy: number): Ambiguity['severity'] {
  if (clusters <= 1) return 'none';
  return normalizedEntropy >= 0.75 ? 'high' : 'medium';
}

/** The member with the highest average similarity to the rest of its cluster. */
export function medoid(members: readonly number[], similarity: Similarity): number {
  let best = members[0]!;
  let bestScore = -Infinity;
  for (const i of members) {
    let total = 0;
    for (const j of members) if (i !== j) total += similarity(i, j);
    const score = members.length > 1 ? total / (members.length - 1) : 0;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return best;
}

export function readingText(text: string): string {
  return capitalize(text.trim().replace(/[.。]+$/u, ''));
}

/** Cosine similarity of two vectors. */
export function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  return normA && normB ? dot / Math.sqrt(normA * normB) : 0;
}

const TIME_UNITS: [RegExp, string][] = [
  [/\b(?:days?|daily|din)\b/i, 'day'],
  [/\b(?:weeks?|weekly|hafte|hafton)\b/i, 'week'],
  [/\b(?:months?|monthly|mahine|mahina)\b/i, 'month'],
  [/\b(?:years?|yearly|annual|saal)\b/i, 'year'],
];

/**
 * Embeddings can't tell "within a week" from "within a month" (they score 0.92 apart). Two readings with
 * different numbers, or different time units, never count as the same meaning.
 */
export function quantitiesDiffer(
  a: string,
  b: string,
  numbersIn: (text: string) => number[],
): boolean {
  const unitsOf = (text: string) =>
    new Set(TIME_UNITS.filter(([pattern]) => pattern.test(text)).map(([, unit]) => unit));
  const unitsA = unitsOf(a);
  const unitsB = unitsOf(b);
  if (unitsA.size && unitsB.size && ![...unitsA].some((unit) => unitsB.has(unit))) return true;
  const numbersA = new Set(numbersIn(a));
  const numbersB = numbersIn(b);
  return numbersA.size > 0 && numbersB.length > 0 && !numbersB.some((n) => numbersA.has(n));
}

/** Jaccard index of stemmed content words: the fallback when embeddings aren't available. */
export function lexicalSimilarity(a: string, b: string, stopwords: ReadonlySet<string>): number {
  const setA = new Set(contentWords(a, stopwords));
  const setB = new Set(contentWords(b, stopwords));
  if (!setA.size && !setB.size) return 1;
  const shared = [...setA].filter((word) => setB.has(word)).length;
  return shared / (setA.size + setB.size - shared);
}

/** Builds the ambiguity for one phrase from its readers' interpretations and a similarity function. */
export function buildAmbiguity(args: {
  phrase: string;
  interpretations: readonly string[];
  similarity: Similarity;
  method: 'embedding' | 'lexical';
  tau?: number;
}): Ambiguity {
  const tau = args.tau ?? (args.method === 'embedding' ? ENGINE.GAP_TAU : ENGINE.GAP_TAU_LEXICAL);
  const clusters = clusterIndices(args.interpretations.length, args.similarity, tau);
  const sizes = clusters.map((cluster) => cluster.length);
  const { entropy: h, normalized } = entropy(sizes);
  const readings: Reading[] = clusters.map((cluster) => ({
    text: readingText(args.interpretations[medoid(cluster, args.similarity)] ?? ''),
    count: cluster.length,
  }));
  return {
    phrase: args.phrase,
    readers: args.interpretations.length,
    readings,
    clusters: clusters.length,
    entropy: Math.round(h * 1000) / 1000,
    normalizedEntropy: Math.round(normalized * 1000) / 1000,
    method: args.method,
    severity: severityOf(clusters.length, normalized),
  };
}

/** Rules mode: the lexicon's common readings, shown without counts. */
export function lexiconAmbiguity(phrase: string, commonReadings: readonly string[]): Ambiguity {
  return {
    phrase,
    readers: 0,
    readings: commonReadings.slice(0, 4).map((text) => ({ text, count: 0 })),
    clusters: Math.min(commonReadings.length, 4),
    entropy: 0,
    normalizedEntropy: 0,
    method: 'lexicon',
    severity: 'medium',
  };
}
