import { describe, expect, it } from 'vitest';
import { isOriginAllowed, parseAllowedOrigins } from '../src/cors';
import { parseEnv } from '../src/env';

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

  it('requires the key and model ids when the provider is gemini, without echoing values', () => {
    const attempt = () => parseEnv({ LLM_PROVIDER: 'gemini', LLM_MODEL_READER: 'secret-ish' });
    expect(attempt).toThrow(/GEMINI_API_KEY is required/);
    expect(attempt).toThrow(/LLM_MODEL_EXTRACT is required/);
    expect(attempt).not.toThrow(/secret-ish/);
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
