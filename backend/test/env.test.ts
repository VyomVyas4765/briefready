import { describe, expect, it } from 'vitest';
import { isOriginAllowed, parseAllowedOrigins } from '../src/cors';
import {
  describeLlmSetup,
  isFallbackLlmConfigured,
  isLlmConfigured,
  isPrimaryLlmConfigured,
  parseEnv,
} from '../src/env';

describe('parseEnv', () => {
  it('applies safe defaults (mock LLM, localhost origin)', () => {
    const env = parseEnv({});
    expect(env.LLM_PROVIDER).toBe('mock');
    expect(env.PORT).toBe(8787);
    expect(env.ALLOWED_ORIGINS).toBe('http://localhost:5173');
    expect(env.SHARE_TTL_DAYS).toBe(7);
  });

  it('treats empty values as not set', () => {
    const env = parseEnv({ GEMINI_API_KEY: '' });
    expect(env.GEMINI_API_KEY).toBeUndefined();
  });

  it('starts without any API key (quick mode only)', () => {
    const env = parseEnv({ LLM_PROVIDER: 'gemini' });
    expect(isLlmConfigured(env)).toBe(false);
    expect(describeLlmSetup(env)).toMatch(/quick mode/);
  });

  it('requires model ids once a key is set, without echoing any values', () => {
    const gemini = () => parseEnv({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'secret-key-value' });
    expect(gemini).toThrow(/LLM_MODEL_EXTRACT is required when GEMINI_API_KEY is set/);
    expect(gemini).not.toThrow(/secret-key-value/);
    const groq = () => parseEnv({ LLM_PROVIDER: 'gemini', GROQ_API_KEY: 'groq-secret' });
    expect(groq).toThrow(/GROQ_MODEL_READER is required when GROQ_API_KEY is set/);
  });

  it('uses Gemini as primary and Groq as fallback, and describes the setup without keys', () => {
    const env = parseEnv({
      LLM_PROVIDER: 'gemini',
      GEMINI_API_KEY: 'gemini-secret',
      LLM_MODEL_EXTRACT: 'flash',
      LLM_MODEL_READER: 'flash-lite',
      EMBEDDING_MODEL: 'embedding',
      GROQ_API_KEY: 'groq-secret',
      GROQ_MODEL_EXTRACT: 'gpt-oss-a',
      GROQ_MODEL_READER: 'gpt-oss-b',
    });
    expect(isPrimaryLlmConfigured(env)).toBe(true);
    expect(isFallbackLlmConfigured(env)).toBe(true);
    expect(env.GROQ_BASE_URL).toBe('https://api.groq.com/openai/v1');
    const description = describeLlmSetup(env);
    expect(description).toBe(
      'AI: Gemini primary (flash, flash-lite) + Groq fallback (gpt-oss-a, gpt-oss-b)',
    );
    expect(description).not.toMatch(/secret/);
  });

  it('ignores the keys in mock mode', () => {
    const env = parseEnv({
      LLM_PROVIDER: 'mock',
      GEMINI_API_KEY: 'k',
      LLM_MODEL_EXTRACT: 'a',
      LLM_MODEL_READER: 'b',
      EMBEDDING_MODEL: 'c',
    });
    expect(isLlmConfigured(env)).toBe(false);
  });

  it('rejects a non-numeric port', () => {
    expect(() => parseEnv({ PORT: 'abc' })).toThrow(/PORT/);
  });
});

describe('allowed origins', () => {
  const patterns = parseAllowedOrigins('https://briefready.app, https://*.vercel.app/ ,');

  it('matches exact origins and ignores trailing slashes and blanks', () => {
    expect(isOriginAllowed('https://briefready.app', patterns)).toBe(true);
    expect(isOriginAllowed('http://briefready.app', patterns)).toBe(false);
  });

  it('lets * match exactly one subdomain label', () => {
    expect(isOriginAllowed('https://preview-123.vercel.app', patterns)).toBe(true);
    expect(isOriginAllowed('https://vercel.app', patterns)).toBe(false);
    expect(isOriginAllowed('https://a.b.vercel.app', patterns)).toBe(false);
    expect(isOriginAllowed('https://evil.com/.vercel.app', patterns)).toBe(false);
  });
});
