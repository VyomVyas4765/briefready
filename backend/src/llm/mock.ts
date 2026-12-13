/**
 * A deterministic stand-in for the AI, for tests, CI and working without a key. It answers like a careful
 * model would, using the rules engine, and can fail in each of the ways the real providers do.
 */
import { createHash } from 'node:crypto';
import {
  compileLexicon,
  prepareTextInput,
  rulesPipeline,
  type ExtractionOutput,
} from '@briefready/shared';
import {
  LlmError,
  normalizeVector,
  type EmbedArgs,
  type GenerateJsonArgs,
  type GenerateJsonResult,
  type LlmAdapter,
} from './LlmAdapter';

export type MockFailure =
  'fail-extract' | 'invalid-json' | 'two-readers' | 'embed-fail' | 'slow' | 'fail-all';

export interface MockOptions {
  failures?: MockFailure[];
  /** Delay for the "slow" failure mode. */
  slowMs?: number;
}

export function promptHash(system: string, user: string): string {
  return createHash('sha256').update(`${system}\n\n${user}`).digest('hex');
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new LlmError('timeout', 'mock', 'Mock request timed out'));
      },
      { once: true },
    );
  });
}

/** Pulls the client's text back out of a prompt (between our markers). */
function textBetweenMarkers(user: string): string {
  const match = /<<<(?:CLIENT_TEXT|CHAT)\n([\s\S]*?)\n(?:CLIENT_TEXT|CHAT)>>>/.exec(user);
  return match?.[1] ?? '';
}

/** A plausible, schema-valid extraction built from the rules engine's points. */
function syntheticExtraction(user: string): ExtractionOutput {
  const text = textBetweenMarkers(user);
  const analysis = rulesPipeline(prepareTextInput(text));
  const quotes = (status: string) => analysis.points.filter((point) => point.status === status);
  return {
    isProjectRequest: analysis.isProjectRequest,
    injectionDetected: analysis.injectionDetected,
    projectTypes: analysis.projectTypes.map((type) => ({
      type: type.id,
      confidence: type.confidence,
    })),
    points: [...quotes('confirmed'), ...quotes('unclear')].map((point) => ({
      statement: point.statement,
      quote: point.quotes[0]?.text ?? '',
      messageId: undefined,
      contextMessageId: undefined,
      slotId: point.slotId,
      kind: point.kind,
      vague: point.status === 'unclear',
    })),
    vaguePhrases: analysis.aids.loadedWords.map((word) => ({
      phrase: word.term,
      reason: word.why,
      category: 'taste' as const,
      messageId: undefined,
    })),
    likeReferences: analysis.aids.likeRefs.map((ref) => ({
      reference: ref.reference,
      quote: ref.quote.text,
      messageId: undefined,
    })),
    contradictions: analysis.aids.contradictions.map((c) => ({
      quoteA: c.a.text,
      quoteB: c.b.text,
      note: c.note,
      slotId: c.slotId,
    })),
    inclusions: analysis.aids.inclusions
      .filter((state) => state.state !== 'not_mentioned' && state.quote)
      .map((state) => ({
        itemId: state.itemId,
        stance: state.state as 'included' | 'excluded',
        quote: state.quote!.text,
      })),
  };
}

/** Each reader picks a different common reading, so four readers disagree the way real ones often do. */
function syntheticReadings(
  user: string,
  readerIndex: number,
): { readings: { phraseId: string; interpretation: string }[] } {
  const lex = compileLexicon();
  const readings: { phraseId: string; interpretation: string }[] = [];
  for (const m of user.matchAll(/^- (p\d+): "([^"]*)"/gm)) {
    const phraseId = m[1]!;
    const phrase = m[2]!.toLowerCase();
    const word =
      lex.loadedByTerm.get(phrase) ??
      [...lex.loadedByTerm.entries()].find(([term]) => phrase.includes(term))?.[1];
    const options = word?.commonReadings ?? [`The usual meaning of "${m[2]}"`];
    readings.push({ phraseId, interpretation: options[readerIndex % options.length]! });
  }
  return { readings };
}

/** A deterministic bag-of-words vector: texts sharing words point the same way. */
function wordVector(text: string, dimensions = 64): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    const index = createHash('md5').update(word).digest().readUInt32BE(0) % dimensions;
    vector[index] = (vector[index] ?? 0) + 1;
  }
  return normalizeVector(vector);
}

export class MockAdapter implements LlmAdapter {
  readonly name = 'mock';
  readonly embeddingModel = 'mock-embedding';
  private readonly failures: Set<MockFailure>;
  private readonly calls = new Map<string, number>();
  private readonly slowMs: number;

  constructor(options: MockOptions = {}) {
    this.failures = new Set(options.failures ?? []);
    this.slowMs = options.slowMs ?? 60_000;
  }

  async generateJson(args: GenerateJsonArgs): Promise<GenerateJsonResult> {
    const hash = promptHash(args.system, args.user);
    const call = this.calls.get(hash) ?? 0;
    this.calls.set(hash, call + 1);
    const result = (data: unknown): GenerateJsonResult => ({
      data,
      provider: this.name,
      model: `mock-${args.role}`,
    });

    if (this.failures.has('fail-all')) throw new LlmError('server', this.name, 'Mock failure', 503);
    if (this.failures.has('slow'))
      await sleep(
        this.slowMs,
        AbortSignal.any([
          AbortSignal.timeout(args.timeoutMs),
          ...(args.signal ? [args.signal] : []),
        ]),
      );

    if (args.role === 'extract') {
      if (this.failures.has('fail-extract'))
        throw new LlmError('server', this.name, 'Mock extraction failure', 503);
      if (this.failures.has('invalid-json') && !args.followUp)
        return result({ points: 'not a list' });
      return result(syntheticExtraction(args.user));
    }
    if (this.failures.has('two-readers') && call >= 2) {
      throw new LlmError('server', this.name, 'Mock reader failure', 503);
    }
    return result(syntheticReadings(args.user, call));
  }

  async embed(args: EmbedArgs): Promise<number[][]> {
    if (this.failures.has('embed-fail') || this.failures.has('fail-all')) {
      throw new LlmError('server', this.name, 'Mock embedding failure', 503);
    }
    return args.texts.map((text) => wordVector(text));
  }
}
