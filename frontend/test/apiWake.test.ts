import { afterEach, describe, expect, it, vi } from 'vitest';

// A fresh copy of the module per test, so its state starts at "unknown".
async function load() {
  vi.resetModules();
  return import('../src/lib/apiWake');
}

const ok = () => new Response('{"ok":true}', { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe('wakeApi', () => {
  it('reports a slow first answer as waking, then ready', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => setTimeout(() => resolve(ok()), 1_800))),
    );
    const api = await load();
    const seen: string[] = [];
    const waking = api.wakeApi();
    await new Promise((resolve) => setTimeout(resolve, 1_650));
    seen.push(api.apiIsAwake() ? 'ready' : 'not yet');
    expect(await waking).toBe(true);
    seen.push(api.apiIsAwake() ? 'ready' : 'not yet');
    expect(seen).toEqual(['not yet', 'ready']);
  });

  it('keeps trying through start-up errors until the server answers', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls += 1;
        if (calls === 1) throw new TypeError('Failed to fetch');
        if (calls === 2) return new Response('', { status: 502 });
        return ok();
      }),
    );
    const api = await load();
    expect(await api.wakeApi()).toBe(true);
    expect(calls).toBe(3);
  }, 15_000);

  it('shares one check and skips it while the server is known to be awake', async () => {
    const fetchMock = vi.fn(async () => ok());
    vi.stubGlobal('fetch', fetchMock);
    const api = await load();
    await Promise.all([api.wakeApi(), api.wakeApi(), api.wakeApi()]);
    await api.wakeApi();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
