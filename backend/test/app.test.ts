import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ApiErrorSchema, ENGINE_VERSION, HealthResponseSchema } from '@briefready/shared';
import { createApp } from '../src/app';
import { parseEnv } from '../src/env';
import { createLogger } from '../src/logger';

function makeApp(overrides: NodeJS.ProcessEnv = {}) {
  const env = parseEnv({ NODE_ENV: 'test', ...overrides });
  return createApp(env, createLogger(env));
}

describe('GET /api/health', () => {
  it('returns a valid health response', async () => {
    const res = await request(makeApp()).get('/api/health');
    expect(res.status).toBe(200);
    const body = HealthResponseSchema.parse(res.body);
    expect(body.engineVersion).toBe(ENGINE_VERSION);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('reports the LLM as missing in mock mode and configured with a Gemini key', async () => {
    const mock = await request(makeApp()).get('/api/health');
    expect(mock.body.llm).toBe('missing');

    const gemini = await request(
      makeApp({
        LLM_PROVIDER: 'gemini',
        GEMINI_API_KEY: 'test-key',
        LLM_MODEL_EXTRACT: 'extract-model',
        LLM_MODEL_READER: 'reader-model',
        EMBEDDING_MODEL: 'embedding-model',
      }),
    ).get('/api/health');
    expect(gemini.body.llm).toBe('configured');
  });

  it('sets a request id header', async () => {
    const res = await request(makeApp()).get('/api/health');
    expect(res.headers['x-request-id']).toMatch(/^[A-Za-z0-9-]{8,64}$/);
  });
});

describe('unknown routes', () => {
  it('returns a friendly JSON 404', async () => {
    const res = await request(makeApp()).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(ApiErrorSchema.parse(res.body).error).toBe('not_found');
  });
});

describe('CORS', () => {
  const app = makeApp({ ALLOWED_ORIGINS: 'http://localhost:5173,https://*.vercel.app' });

  it('allows listed and wildcard origins', async () => {
    const local = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(local.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const preview = await request(app)
      .get('/api/health')
      .set('Origin', 'https://briefready-git-main.vercel.app');
    expect(preview.headers['access-control-allow-origin']).toBe(
      'https://briefready-git-main.vercel.app',
    );
  });

  it('does not allow other origins', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('security headers', () => {
  it('sends helmet headers and hides the framework', async () => {
    const res = await request(makeApp()).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
