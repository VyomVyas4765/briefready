/** Builds the AI connection from the environment: Gemini first, Groq as the fallback, or the mock. */
import { isFallbackLlmConfigured, isPrimaryLlmConfigured, type Env } from '../env';
import type { Logger } from '../logger';
import { GeminiAdapter } from './gemini';
import { GroqAdapter } from './groq';
import type { LlmAdapter } from './LlmAdapter';
import { MockAdapter } from './mock';
import { ResilientLlm } from './resilient';

/** null means "no AI configured": every analysis runs in quick mode. */
export function createLlmFromEnv(env: Env, logger: Logger): LlmAdapter | null {
  if (env.LLM_PROVIDER === 'mock') {
    return new ResilientLlm({
      primary: new MockAdapter(),
      maxConcurrency: env.LLM_MAX_CONCURRENCY,
      logger,
      retryDelayMs: { min: 0, max: 0 },
    });
  }
  const gemini = isPrimaryLlmConfigured(env)
    ? new GeminiAdapter({
        apiKey: env.GEMINI_API_KEY!,
        models: {
          extract: env.LLM_MODEL_EXTRACT!,
          reader: env.LLM_MODEL_READER!,
          embedding: env.EMBEDDING_MODEL!,
        },
      })
    : undefined;
  const groq = isFallbackLlmConfigured(env)
    ? new GroqAdapter({
        apiKey: env.GROQ_API_KEY!,
        baseUrl: env.GROQ_BASE_URL,
        models: { extract: env.GROQ_MODEL_EXTRACT!, reader: env.GROQ_MODEL_READER! },
      })
    : undefined;
  const primary = gemini ?? groq;
  if (!primary) return null;
  return new ResilientLlm({
    primary,
    ...(gemini && groq ? { fallback: groq } : {}),
    maxConcurrency: env.LLM_MAX_CONCURRENCY,
    logger,
  });
}
