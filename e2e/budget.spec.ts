import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

/**
 * Size budget: the JavaScript a first visit downloads to start the landing page and Home, gzipped (level 9),
 * from the same build the other tests use. A change that makes either page heavier fails here instead of
 * slowing phones unnoticed.
 *
 * Counted: every script the page requests until the network is quiet, with the browser's idle callback
 * switched off. Code that waits for idle (the toasts' library) is not part of starting the page, and on a
 * slow machine idle can come before or after the load event, so counting it would make the result depend on
 * timing.
 */
const BUDGET_KB: Record<string, number> = { '/': 150, '/app': 200 };
const DIST = fileURLToPath(new URL('../frontend/dist', import.meta.url));

for (const [path, budget] of Object.entries(BUDGET_KB)) {
  test(`S1 ${path} starts with at most ${budget} KB of JavaScript (gzip)`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the same files on every screen: measured once');
    await page.addInitScript(() => {
      window.requestIdleCallback = () => 0;
    });
    const origin = new URL(testInfo.project.use.baseURL!).origin;
    const scripts = new Set<string>();
    let last = Date.now();
    page.on('request', (request) => {
      if (request.resourceType() !== 'script') return;
      const url = new URL(request.url());
      if (url.origin === origin) scripts.add(url.pathname);
      last = Date.now();
    });
    await page.goto(path, { waitUntil: 'load' });
    await expect.poll(() => Date.now() - last, { timeout: 15_000 }).toBeGreaterThan(1500);

    const sizes = [...scripts].map((file) => ({
      file,
      kb: gzipSync(readFileSync(DIST + file), { level: 9 }).length / 1024,
    }));
    const total = sizes.reduce((sum, { kb }) => sum + kb, 0);
    const largest = [...sizes]
      .sort((a, b) => b.kb - a.kb)
      .slice(0, 5)
      .map(({ file, kb }) => `${file} ${kb.toFixed(1)} KB`)
      .join(', ');
    testInfo.annotations.push({
      type: 'size',
      description: `${path}: ${scripts.size} scripts, ${total.toFixed(1)} KB gzip`,
    });
    expect(scripts.size).toBeGreaterThan(0);
    expect(total, `${path}: ${total.toFixed(1)} KB gzip; largest: ${largest}`).toBeLessThanOrEqual(
      budget,
    );
  });
}
