/** Environment variables, validated once at startup. Values are never logged. */
import { z } from 'zod';

/** Treats an empty value (`KEY=` in a .env file) as not set. */
const optionalString = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().min(1).optional(),
);

const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: positiveInt(8787),
    /** "gemini" uses the real AI (with Groq as the fallback when its key is set); "mock" uses a stand-in AI. */
    LLM_PROVIDER: z.enum(['gemini', 'mock']).default('mock'),

    // Primary AI: Google Gemini. Model ids are never hard-coded: they come from these variables.
    GEMINI_API_KEY: optionalString,
    LLM_MODEL_EXTRACT: optionalString,
    LLM_MODEL_READER: optionalString,
    EMBEDDING_MODEL: optionalString,
    /** Gemini model for voice notes and screenshots (it must take audio and images); defaults to LLM_MODEL_READER. */
    LLM_MODEL_MEDIA: optionalString,

    // Fallback AI: Groq (open models such as gpt-oss), used when Gemini fails or runs out of quota. Groq has no embeddings, so
    // clustering falls back to word overlap when Gemini is unavailable.
    GROQ_API_KEY: optionalString,
    GROQ_BASE_URL: z.url().default('https://api.groq.com/openai/v1'),
    GROQ_MODEL_EXTRACT: optionalString,
    GROQ_MODEL_READER: optionalString,
    /** Groq speech model for voice notes (e.g. Whisper); unset means Gemini transcribes. */
    GROQ_MODEL_TRANSCRIBE: optionalString,
    /** Groq vision model, the fallback for screenshots (it can't place bubbles). */
    GROQ_MODEL_VISION: optionalString,

    MONGODB_URI: optionalString,
    /** "memory" keeps share links in process memory (end-to-end tests); otherwise MongoDB when MONGODB_URI is set. */
    SHARE_STORE: z.enum(['mongo', 'memory']).optional(),
    /** Comma-separated; `*` matches one subdomain label, e.g. https://*.vercel.app */
    ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
    PUBLIC_APP_URL: z.url().default('http://localhost:5173'),
    SHARE_TTL_DAYS: positiveInt(7),
    RATE_LIMIT_ANALYZE_PER_10MIN: positiveInt(20),
    RATE_LIMIT_SHARES_PER_HOUR: positiveInt(30),
    /** Clients sending answers through a link (each send replaces the earlier answers). */
    RATE_LIMIT_REPLIES_PER_HOUR: positiveInt(60),
    /** Voice notes and screenshots read, per address (each image counts once). */
    RATE_LIMIT_MEDIA_PER_HOUR: positiveInt(40),
    /** Live call chunks transcribed, per address (a 30-minute call is about 180). */
    RATE_LIMIT_CALL_CHUNKS_PER_HOUR: positiveInt(400),
    /** "Not useful" taps, per address. */
    RATE_LIMIT_FEEDBACK_PER_HOUR: positiveInt(120),
    /** CI's password for posting eval runs to the Trust report (unset: posting is turned off). */
    TRUST_TOKEN: optionalString,
    LLM_MAX_CONCURRENCY: positiveInt(8),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
  })
  .superRefine((env, ctx) => {
    // A missing key is fine (the app runs in quick mode); a key without its model ids is a mistake.
    const requireAll = (keys: readonly (keyof typeof env)[], because: string) => {
      for (const key of keys) {
        if (!env[key])
          ctx.addIssue({ code: 'custom', path: [key], message: `${key} is required ${because}` });
      }
    };
    if (env.LLM_PROVIDER === 'gemini' && env.GEMINI_API_KEY) {
      requireAll(
        ['LLM_MODEL_EXTRACT', 'LLM_MODEL_READER', 'EMBEDDING_MODEL'],
        'when GEMINI_API_KEY is set',
      );
    }
    if (env.GROQ_API_KEY) {
      requireAll(['GROQ_MODEL_EXTRACT', 'GROQ_MODEL_READER'], 'when GROQ_API_KEY is set');
    }
  });

export type Env = z.infer<typeof EnvSchema>;

/** Parses the environment or throws an error that names the problem variables (never their values). */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `- ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return result.data;
}

/** The primary AI (Gemini) is set up. */
export function isPrimaryLlmConfigured(env: Env): boolean {
  return env.LLM_PROVIDER === 'gemini' && Boolean(env.GEMINI_API_KEY);
}

/** The fallback AI (Groq) is set up. */
export function isFallbackLlmConfigured(env: Env): boolean {
  return env.LLM_PROVIDER === 'gemini' && Boolean(env.GROQ_API_KEY);
}

/** True when any real AI provider is set up (the health check reports this). */
export function isLlmConfigured(env: Env): boolean {
  return isPrimaryLlmConfigured(env) || isFallbackLlmConfigured(env);
}

/** A one-line description of the AI setup for the startup log (never includes keys). */
export function describeLlmSetup(env: Env): string {
  if (env.LLM_PROVIDER === 'mock') return 'AI: mock stand-in (LLM_PROVIDER=mock)';
  const parts: string[] = [];
  if (isPrimaryLlmConfigured(env))
    parts.push(`Gemini primary (${env.LLM_MODEL_EXTRACT}, ${env.LLM_MODEL_READER})`);
  if (isFallbackLlmConfigured(env))
    parts.push(`Groq fallback (${env.GROQ_MODEL_EXTRACT}, ${env.GROQ_MODEL_READER})`);
  return parts.length
    ? `AI: ${parts.join(' + ')}`
    : 'AI: no API key set, so analyses use quick mode (built-in rules) only';
}
