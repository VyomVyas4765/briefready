/**
 * Wraps the providers with the reliability rules: a global concurrency limit, one retry (after a short random
 * wait) on rate limits and server errors, then the fallback provider. After a rate-limit or quota error the
 * primary is skipped for a cooling-off period, so users aren't kept waiting on a provider that is out of quota.
 */
import pLimit from 'p-limit';
import type { Logger } from '../logger';
import {
  LlmError,
  type EmbedArgs,
  type GenerateJsonArgs,
  type GenerateJsonResult,
  type LlmAdapter,
} from './LlmAdapter';

export interface ResilientOptions {
  primary: LlmAdapter;
  fallback?: LlmAdapter;
  maxConcurrency: number;
  logger?: Logger;
  /** How long to skip a provider after it reports a rate limit or quota error. */
  coolOffMs?: number;
  /** Random wait before the one retry. */
  retryDelayMs?: { min: number; max: number };
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class ResilientLlm implements LlmAdapter {
  readonly name: string;
  readonly embeddingModel?: string;
  private readonly options: ResilientOptions;
  private readonly limit: ReturnType<typeof pLimit>;
  private readonly coolingUntil = new Map<string, number>();

  constructor(options: ResilientOptions) {
    this.options = options;
    this.name = options.fallback
      ? `${options.primary.name}+${options.fallback.name}`
      : options.primary.name;
    if (options.primary.embeddingModel) this.embeddingModel = options.primary.embeddingModel;
    this.limit = pLimit(options.maxConcurrency);
  }

  private isCooling(adapter: LlmAdapter): boolean {
    return (this.coolingUntil.get(adapter.name) ?? 0) > Date.now();
  }

  /** One try, plus one retry for retryable errors. */
  private async attempt<T>(
    adapter: LlmAdapter,
    run: () => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    try {
      return await this.limit(run);
    } catch (error) {
      const failure =
        error instanceof LlmError ? error : new LlmError('network', adapter.name, 'Request failed');
      if (failure.kind === 'rate_limited') {
        this.coolingUntil.set(adapter.name, Date.now() + (this.options.coolOffMs ?? 60_000));
      }
      if (!failure.retryable || signal?.aborted) throw failure;
      const { min, max } = this.options.retryDelayMs ?? { min: 1_000, max: 2_000 };
      await (this.options.sleep ?? defaultSleep)(min + Math.random() * (max - min));
      return await this.limit(run);
    }
  }

  async generateJson(args: GenerateJsonArgs): Promise<GenerateJsonResult> {
    const { primary, fallback, logger } = this.options;
    const order = [primary, ...(fallback ? [fallback] : [])];
    // A cooling primary goes to the back of the line (it is still tried if the fallback fails too).
    if (fallback && this.isCooling(primary) && !this.isCooling(fallback)) order.reverse();
    let lastError: unknown;
    for (const adapter of order) {
      try {
        return await this.attempt(adapter, () => adapter.generateJson(args), args.signal);
      } catch (error) {
        lastError = error;
        if (args.signal?.aborted) break;
        const kind = error instanceof LlmError ? error.kind : 'unknown';
        logger?.warn({ provider: adapter.name, role: args.role, kind }, 'LLM call failed');
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new LlmError('network', this.name, 'All providers failed');
  }

  async embed(args: EmbedArgs): Promise<number[][]> {
    const { primary, fallback } = this.options;
    for (const adapter of [primary, ...(fallback ? [fallback] : [])]) {
      if (!adapter.embeddingModel) continue;
      try {
        return await this.attempt(adapter, () => adapter.embed(args), args.signal);
      } catch (error) {
        if (args.signal?.aborted) throw error;
        this.options.logger?.warn(
          { provider: adapter.name, kind: error instanceof LlmError ? error.kind : 'unknown' },
          'Embedding call failed',
        );
      }
    }
    throw new LlmError('unsupported', this.name, 'No embedding provider available');
  }
}
