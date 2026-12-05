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
    LLM_PROVIDER: z.enum(['gemini', 'mock']).default('mock'),
    GEMINI_API_KEY: optionalString,
    // Model ids are never hard-coded: they come from these variables.
    LLM_MODEL_EXTRACT: optionalString,
    LLM_MODEL_READER: optionalString,
    EMBEDDING_MODEL: optionalString,
    MONGODB_URI: optionalString,
    /** Comma-separated; `*` matches one subdomain label, e.g. https://*.vercel.app */
    ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
    PUBLIC_APP_URL: z.url().default('http://localhost:5173'),
    SHARE_TTL_DAYS: positiveInt(7),
    RATE_LIMIT_ANALYZE_PER_10MIN: positiveInt(20),
    RATE_LIMIT_SHARES_PER_HOUR: positiveInt(30),
    LLM_MAX_CONCURRENCY: positiveInt(8),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
  })
  .superRefine((env, ctx) => {
    if (env.LLM_PROVIDER !== 'gemini') return;
    const required = [
      'GEMINI_API_KEY',
      'LLM_MODEL_EXTRACT',
      'LLM_MODEL_READER',
      'EMBEDDING_MODEL',
    ] as const;
    for (const key of required) {
      if (!env[key]) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required when LLM_PROVIDER is "gemini"`,
        });
      }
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

/** True when a real LLM provider is set up (the health check reports this). */
export function isLlmConfigured(env: Env): boolean {
  return env.LLM_PROVIDER === 'gemini' && Boolean(env.GEMINI_API_KEY);
}
