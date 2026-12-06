/**
 * The one door to the AI. The engine never talks to a provider directly, so providers can be swapped (or
 * mocked in tests) without touching anything else.
 */

/** Which job a call does; each provider maps it to its own model (set in the environment, never hard-coded). */
export type LlmRole = 'extract' | 'reader';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface GenerateJsonArgs {
  role: LlmRole;
  system: string;
  user: string;
  /** Extra turns after the first user message (used for the one-time repair request). */
  followUp?: ChatTurn[];
  /** JSON schema describing the expected object. */
  schema: JsonSchema;
  /** Name for the schema (some providers require one). */
  schemaName: string;
  temperature: number;
  topP?: number;
  maxOutputTokens: number;
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface GenerateJsonResult {
  data: unknown;
  usage?: { inputTokens: number; outputTokens: number };
  provider: string;
  model: string;
}

export interface EmbedArgs {
  texts: string[];
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface LlmAdapter {
  readonly name: string;
  generateJson(args: GenerateJsonArgs): Promise<GenerateJsonResult>;
  /** Unit-length vectors for semantic similarity. Throws LlmError('unsupported') if the provider has none. */
  embed(args: EmbedArgs): Promise<number[][]>;
  /** The embedding model id (part of the embedding cache key). */
  readonly embeddingModel?: string;
}

export type JsonSchema = { [key: string]: unknown };

export type LlmErrorKind =
  | 'rate_limited'
  | 'server'
  | 'timeout'
  | 'network'
  | 'bad_request'
  | 'auth'
  | 'unsupported'
  | 'invalid_output';

/** A provider failure, classified so the caller knows whether to retry, fall back or give up. */
export class LlmError extends Error {
  readonly kind: LlmErrorKind;
  readonly status: number | undefined;
  readonly provider: string;

  constructor(kind: LlmErrorKind, provider: string, message: string, status?: number) {
    super(message);
    this.name = 'LlmError';
    this.kind = kind;
    this.provider = provider;
    this.status = status;
  }

  /** Worth one more try with the same provider after a short wait. */
  get retryable(): boolean {
    return this.kind === 'rate_limited' || this.kind === 'server' || this.kind === 'network';
  }
}

export function classifyStatus(status: number): LlmErrorKind {
  if (status === 429) return 'rate_limited';
  if (status === 401 || status === 403) return 'auth';
  if (status === 408) return 'timeout';
  if (status >= 500) return 'server';
  return 'bad_request';
}

/** Combines a caller's abort signal with a timeout. */
export function withTimeout(timeoutMs: number, signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
}

/**
 * Removes length limits (maxItems, minItems, maxLength) at every level. Providers compile schemas into
 * decoding constraints, and long nested limits make those too large ("too many states"); our Zod parsers
 * enforce the limits instead.
 */
export function withoutLengthLimits(schema: JsonSchema): JsonSchema {
  const { maxItems: _maxItems, minItems: _minItems, maxLength: _maxLength, ...rest } = schema;
  const result: JsonSchema = { ...rest };
  if (rest.properties && typeof rest.properties === 'object') {
    result.properties = Object.fromEntries(
      Object.entries(rest.properties as Record<string, JsonSchema>).map(([key, value]) => [
        key,
        withoutLengthLimits(value),
      ]),
    );
  }
  if (rest.items && typeof rest.items === 'object')
    result.items = withoutLengthLimits(rest.items as JsonSchema);
  return result;
}

/** Normalises vectors to unit length, so cosine similarity is a plain dot product. */
export function normalizeVector(vector: readonly number[]): number[] {
  const length = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return length ? vector.map((value) => value / length) : [...vector];
}

/** Parses a model's JSON text, tolerating a ```json fence around it. */
export function parseJsonText(text: string, provider: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new LlmError('invalid_output', provider, 'The model did not return valid JSON');
  }
}
