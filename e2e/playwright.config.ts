import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests (docs/06 §4): the production build of the web app against the API with the mock AI and
 * in-memory share links, so runs are repeatable and need no keys or database.
 *
 *   npm run test:e2e                     builds the web app, starts both servers, runs every project
 *   npm run test:e2e -- --project=desktop
 *
 * Locally the browser is the installed Chrome; CI installs Playwright's Chromium. The phone projects use the
 * Pixel 7 and iPhone 14 screen, touch and user agent, emulated in Chromium. The browser extension's tests
 * (extension.spec.ts) run once, in Playwright's Chromium, which they launch themselves with the extension.
 */
const WEB = 4173;
const API = 8788;
const ci = Boolean(process.env.CI);
const chromium = ci ? {} : { channel: 'chrome' as const };

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results/e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: ci ? 2 : 3,
  retries: ci ? 1 : 0,
  reporter: ci
    ? [['github'], ['html', { open: 'never', outputFolder: '../test-results/e2e-report' }]]
    : 'list',
  use: {
    baseURL: `http://localhost:${WEB}`,
    trace: 'retain-on-failure',
    // The PWA was checked separately; here the service worker would stand between the page and route mocks.
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    // A fake microphone (a tone) that's allowed without asking: the live call assistant records from it.
    launchOptions: {
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: /extension\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, ...chromium },
    },
    {
      name: 'pixel-7',
      testIgnore: /extension\.spec\.ts/,
      use: { ...devices['Pixel 7'], ...chromium },
    },
    {
      name: 'iphone-14',
      testIgnore: /extension\.spec\.ts/,
      use: { ...devices['iPhone 14'], browserName: 'chromium', ...chromium },
    },
    { name: 'extension', testMatch: /extension\.spec\.ts/ },
  ],
  webServer: [
    {
      command: 'npx tsx backend/src/index.ts',
      cwd: '..',
      port: API,
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'test',
        PORT: String(API),
        LLM_PROVIDER: 'mock',
        SHARE_STORE: 'memory',
        RATE_LIMIT_ANALYZE_PER_10MIN: '10000',
        RATE_LIMIT_SHARES_PER_HOUR: '10000',
        RATE_LIMIT_REPLIES_PER_HOUR: '10000',
        RATE_LIMIT_MEDIA_PER_HOUR: '10000',
        RATE_LIMIT_CALL_CHUNKS_PER_HOUR: '10000',
        RATE_LIMIT_FEEDBACK_PER_HOUR: '10000',
        TRUST_TOKEN: 'e2e-trust-token-for-tests-only',
        ALLOWED_ORIGINS: `http://localhost:${WEB}`,
        PUBLIC_APP_URL: `http://localhost:${WEB}`,
        LOG_LEVEL: 'warn',
      },
    },
    {
      command: `npm run build -w frontend && npm run preview -w frontend -- --port ${WEB} --strictPort`,
      cwd: '..',
      port: WEB,
      reuseExistingServer: false,
      timeout: 180_000,
      env: { API_PROXY_TARGET: `http://localhost:${API}` },
    },
  ],
});
