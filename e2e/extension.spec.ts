import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, FrameLocator, Page, Worker } from '@playwright/test';
import { chromium, expect, test } from '@playwright/test';
import JSZip from 'jszip';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/**
 * The browser extension (Stage 17), loaded unpacked in Chromium from the zip the site serves at
 * /downloads/briefready-extension.zip: the file people download.
 *
 * Two changes to that copy, both for the test only:
 * - it opens the local site instead of the live one (config.js);
 * - it may read the test's pages (host_permissions). A real right-click grants that for the clicked tab
 *   (activeTab), but no test can click the browser's own menu, so the test runs what the click runs
 *   (`self.checkSelection` in the background worker) and needs the permission up front.
 *
 * The side panel itself can't be opened by a test (the browser opens it only for a real click), so its
 * page is opened in a tab beside the page with the selection, in the same window.
 */

const APP = 'http://localhost:4173';
const CLIENT_PAGE = 'http://client.test/chat';
const LOCKED_PAGE = 'http://locked.test/note';

/** A client's messages as a chat site shows them: one per line, with the invisible marks such sites add. */
const CHAT_HTML = `<!doctype html><html lang="en"><head><title>Chat with Ritu</title></head><body>
<main id="messages">
  <div>&lrm;Hi, we run a small yoga studio in Pune.</div>
  <div>Need a simple website with class timings and online booking.&nbsp;</div>
  <div>Budget around 20k, live before Diwali.</div>
</main></body></html>`;
const CHAT_TEXT =
  'Hi, we run a small yoga studio in Pune.\n' +
  'Need a simple website with class timings and online booking.\n' +
  'Budget around 20k, live before Diwali.';

const COUNTS = /Confirmed \d+ · Unclear \d+ · Missing \d+/;

/** Just enough of chrome.* for the calls made from the background worker below. */
interface Chrome {
  tabs: {
    query(query: object): Promise<{ id: number; windowId: number }[]>;
    create(props: { url: string; windowId: number }): Promise<unknown>;
  };
  storage: { session: { get(key: string): Promise<Record<string, unknown>> } };
}
type Click = { tab: { id: number; windowId: number }; frameId: number; selectionText: string };
type Worker$ = { chrome: Chrome; checkSelection: (click: Click) => Promise<string> };

let dir = '';
let context: BrowserContext;
let worker: Worker;
let extensionId = '';
let requested: string[] = [];

async function unpackExtension(): Promise<string> {
  const response = await fetch(`${APP}/downloads/briefready-extension.zip`);
  expect(response.ok, 'the site serves the extension zip').toBe(true);
  const zip = await JSZip.loadAsync(await response.arrayBuffer());
  const out = mkdtempSync(join(tmpdir(), 'briefready-extension-'));
  for (const file of Object.values(zip.files)) {
    if (file.dir) continue;
    mkdirSync(dirname(join(out, file.name)), { recursive: true });
    writeFileSync(join(out, file.name), await file.async('nodebuffer'));
  }
  const configPath = join(out, 'config.js');
  const config = readFileSync(configPath, 'utf8');
  const local = config.replace('https://briefready-five-jade.vercel.app', APP);
  expect(local, 'config.js names the live site').not.toBe(config);
  writeFileSync(configPath, local);
  const manifestPath = join(out, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
  expect(manifest.host_permissions, 'the real extension asks for no site access').toBeUndefined();
  manifest.host_permissions = ['http://client.test/*'];
  writeFileSync(manifestPath, JSON.stringify(manifest));
  return out;
}

async function launch(): Promise<void> {
  dir = await unpackExtension();
  context = await chromium.launchPersistentContext('', {
    // Playwright's own Chromium: branded Chrome no longer loads extensions from the command line.
    channel: 'chromium',
    viewport: { width: 400, height: 820 }, // about the side panel's width
    permissions: ['clipboard-read', 'clipboard-write'],
    args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
  });
  await context.route('http://client.test/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: CHAT_HTML }),
  );
  await context.route('http://locked.test/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Note</title><p>Hi</p>',
    }),
  );
  context.on('request', (request) => requested.push(request.url()));
  worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  extensionId = new URL(worker.url()).host;
}

/**
 * Opens a page and returns its tab's id and window, as the background worker sees them. Found as the newest
 * tab: the extension can't match the address of a page it has no access to.
 */
async function openTab(
  url: string,
): Promise<{ page: Page; tab: { id: number; windowId: number } }> {
  const page = await context.newPage();
  await page.goto(url);
  const tab = await worker.evaluate(async () => {
    const { chrome } = globalThis as unknown as Worker$;
    const tabs = await chrome.tabs.query({});
    return tabs.reduce((newest, t) => (t.id > newest.id ? t : newest));
  });
  return { page, tab: { id: tab.id, windowId: tab.windowId } };
}

/** The side panel's page, in the given window. */
async function openPanel(windowId: number): Promise<{ panel: Page; app: FrameLocator }> {
  const [panel] = await Promise.all([
    context.waitForEvent('page'),
    worker.evaluate(
      ({ url, windowId }) =>
        (globalThis as unknown as Worker$).chrome.tabs.create({ url, windowId }),
      { url: `chrome-extension://${extensionId}/sidepanel.html`, windowId },
    ),
  ]);
  await panel.waitForLoadState();
  return { panel, app: panel.frameLocator('#app') };
}

/** What a click on "Check with BriefReady" runs. */
const check = (click: Click) =>
  worker.evaluate((c) => (globalThis as unknown as Worker$).checkSelection(c), click);

const requestBox = (app: FrameLocator) =>
  app.getByRole('textbox', { name: "The client's request" });

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  requested = [];
  await launch();
});
test.afterAll(async () => {
  await context?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

test('X1 select → check: the panel opens the text, line breaks and all; analyse; open in a tab', async () => {
  const { page: chat, tab } = await openTab(CLIENT_PAGE);
  // The panel is already open on Home (opened from the toolbar).
  const { panel, app } = await openPanel(tab.windowId);
  await expect(app.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(panel.locator('#status')).toBeHidden();
  await expect(requestBox(app)).toHaveValue('');

  // Embed mode: the logo stays in the app, and the screen can move to a full tab.
  await expect(app.getByRole('link', { name: 'BriefReady' })).toHaveAttribute('href', '/app');
  await expect(app.getByRole('link', { name: 'Open in a new tab' })).toHaveAttribute(
    'target',
    '_blank',
  );

  // Select the client's messages, then "Check with BriefReady". The menu's own copy has no line breaks.
  await chat.evaluate(() => {
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('messages')!);
    window.getSelection()!.addRange(range);
  });
  const sent = await check({ tab, frameId: 0, selectionText: CHAT_TEXT.replace(/\n/g, ' ') });
  expect(sent).toBe(CHAT_TEXT);
  await expect(requestBox(app)).toHaveValue(CHAT_TEXT);
  // Taken by the panel, so it isn't shown again the next time the panel opens.
  expect(
    await worker.evaluate(() =>
      (globalThis as unknown as Worker$).chrome.storage.session.get('pending'),
    ),
  ).toEqual({});

  await app
    .getByRole('button', { name: /^Analyse request/ })
    .locator('visible=true')
    .first()
    .click();
  await expect(app.getByText(COUNTS)).toBeVisible();

  // The brief continues in a full tab: same site, same browser, same briefs.
  const [tabPage] = await Promise.all([
    context.waitForEvent('page'),
    app.getByRole('link', { name: 'Open in a new tab' }).click(),
  ]);
  await expect(tabPage).toHaveURL(/\/app\/review\//);
  await expect(tabPage.getByText(COUNTS)).toBeVisible();
  await expect(tabPage.getByRole('link', { name: 'Open in a new tab' })).toHaveCount(0);

  // The client's words were never part of an address the browser requested (they travel after "#").
  expect(requested.filter((url) => url.includes('yoga'))).toEqual([]);
  await tabPage.close();
  await panel.close();
  await chat.close();
});

test('X2 a page the extension may not read: the menu copy is used, and the panel opens with it', async () => {
  const { page, tab } = await openTab(LOCKED_PAGE);
  await check({ tab, frameId: 0, selectionText: '  Need a logo for my cafe by Friday ' });
  // Opened after the click, the panel finds the text waiting.
  const { panel, app } = await openPanel(tab.windowId);
  await expect(requestBox(app)).toHaveValue('Need a logo for my cafe by Friday');
  await expect(panel.locator('#status')).toBeHidden();
  await panel.close();
  await page.close();
});

test('X3 in the panel, the microphone features open in a tab', async () => {
  const { page, tab } = await openTab(LOCKED_PAGE);
  const { panel, app } = await openPanel(tab.windowId);
  await expect(app.getByRole('link', { name: /Live call/ })).toHaveAttribute('target', '_blank');
  await app.getByRole('button', { name: 'Voice note or screenshots' }).click();
  const sheet = app.getByRole('dialog', { name: 'Voice note or screenshots' });
  // Files can still be chosen here; recording moves to a tab.
  await expect(sheet.getByRole('link', { name: 'Record in a new tab' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Record a voice note' })).toHaveCount(0);
  const [recordTab] = await Promise.all([
    context.waitForEvent('page'),
    sheet.getByRole('link', { name: 'Record in a new tab' }).click(),
  ]);
  // In the tab, the sheet is open with Record ready, and the address is plain Home again.
  const tabSheet = recordTab.getByRole('dialog', { name: 'Voice note or screenshots' });
  await expect(tabSheet.getByRole('button', { name: 'Record a voice note' })).toBeVisible();
  await expect(recordTab).toHaveURL(`${APP}/app`);
  await recordTab.close();
  await panel.close();
  await page.close();
});

test('X4 Copy works inside the panel, and the panel passes axe', async () => {
  const { page, tab } = await openTab(LOCKED_PAGE);
  const { panel, app } = await openPanel(tab.windowId);
  await app.getByRole('button', { name: 'Modern website' }).click();
  await expect(app.getByText(/Confirmed 1 · Unclear 2 · Missing \d+/)).toBeVisible();
  await app
    .getByRole('button', { name: /^Build brief/ })
    .locator('visible=true')
    .first()
    .click();
  await app
    .getByRole('button', { name: /^Copy( for client)?$/ })
    .locator('visible=true')
    .first()
    .click();
  const copied = await panel.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('BEFORE I CAN QUOTE');

  await panel.waitForTimeout(1200); // entrance animations settle before contrast is measured
  const results = await new AxeBuilder({ page: panel }).analyze();
  const serious = results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(serious).toEqual([]);
  await panel.close();
  await page.close();
});

test('X5 offline: the panel says so and opens the app on Try again', async () => {
  // A fresh browser: nothing of the site cached yet.
  await context.close();
  rmSync(dir, { recursive: true, force: true });
  await launch();
  const { page, tab } = await openTab(LOCKED_PAGE);
  await context.setOffline(true);
  const { panel, app } = await openPanel(tab.windowId);
  await expect(panel.getByRole('status')).toHaveText(
    "You're offline. BriefReady opens here once you're back online.",
  );
  await context.setOffline(false);
  await panel.getByRole('button', { name: 'Try again' }).click();
  await expect(app.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(panel.locator('#status')).toBeHidden();
  await panel.close();
  await page.close();
});
