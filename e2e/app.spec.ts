import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The core flows from docs/06 §4 (E1–E11), on desktop and phones. */

const CHAT = fileURLToPath(new URL('../data/chat-android-sample.txt', import.meta.url));
const REQUEST =
  'Hi, we run a small yoga studio in Pune. Need a simple website with class timings and online booking. ' +
  'Budget around 20k, live before Diwali.';
const COUNTS = /Confirmed \d+ · Unclear \d+ · Missing \d+/;

const visible = (page: Page, name: RegExp | string) =>
  page.getByRole('button', { name }).locator('visible=true').first();

/** On phones nothing may be wider than the screen (the browser would zoom the page out). */
async function expectNoSideScroll(page: Page) {
  const widths = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    screen: document.documentElement.clientWidth,
    // Fixed bars don't widen the page, but a button running off the edge is just as broken.
    controls: Math.max(
      0,
      ...[...document.querySelectorAll('button, a')]
        // Controls inside a sideways-scrolling area (a carousel, a tab bar) are meant to sit off-screen.
        .filter((el) => {
          for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            if (getComputedStyle(p).overflowX !== 'visible') return false;
          }
          return true;
        })
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .map((r) => Math.ceil(r.right)),
    ),
  }));
  expect(widths.page, 'page wider than the screen').toBeLessThanOrEqual(widths.screen);
  expect(widths.controls, 'a button runs off the screen').toBeLessThanOrEqual(widths.screen);
}

async function analyse(page: Page, text: string) {
  await page.goto('/app');
  await page.getByRole('textbox', { name: "The client's request" }).fill(text);
  await visible(page, /^Analyse request/).click();
  await expect(page).toHaveURL(/\/app\/review\//);
}

// Every flow must run without an uncaught error in the page.
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(() => {
  expect(errors, 'uncaught errors in the page').toEqual([]);
});

test('E1 landing → sample → review → brief → copy', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium-only');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('link', { name: 'Try BriefReady, free' }).first().click();
  await expect(page).toHaveURL(/\/app$/);
  await page.getByRole('button', { name: 'Modern website' }).click();
  await expect(page).toHaveURL(/sample-modern-website/);
  await expect(page.getByText(/Confirmed 1 · Unclear 2 · Missing \d+/)).toBeVisible();
  await visible(page, /^Build brief/).click();
  await expect(page).toHaveURL(/\/app\/brief\/sample-modern-website/);
  await visible(page, /^Copy( for client)?$/).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  // Copy sends the client version: open questions and a next step, never the freelancer's own notes.
  expect(copied).toContain('BEFORE I CAN QUOTE');
  expect(copied).toContain('NEXT STEP');
  expect(copied).not.toMatch(/MY NOTES|Not ready to quote/);
});

test('E2 live analysis → edit guard → keep as assumption', async ({ page }) => {
  await analyse(page, REQUEST);
  await expect(page.getByText(COUNTS)).toBeVisible();
  await page
    .getByRole('button', { name: /^Edit:/ })
    .first()
    .click();
  const field = page.getByRole('textbox', { name: 'Statement' });
  await field.fill('A website with online booking, budget ₹50,000');
  await field.press('Enter');
  await expect(page.getByRole('alert')).toContainText("isn't in the client's words");
  await page.getByRole('button', { name: 'Keep as assumption' }).click();
  await expect(page.getByText("Added by you, not in the client's message").first()).toBeVisible();
});

test('E3 WhatsApp chat import → pick the client → analyse', async ({ page }) => {
  await page.goto('/app');
  await page.locator('input[type=file]').setInputFiles(CHAT);
  const sheet = page.getByRole('dialog', { name: 'Who is the client?' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Use this client' }).click();
  await expect(page.getByText(/WhatsApp chat · \d+ messages/)).toBeVisible();
  await visible(page, /^Analyse request/).click();
  await expect(page.getByText(COUNTS)).toBeVisible();
});

test('E4 a message that is not a request', async ({ page }) => {
  await analyse(page, 'hello! how are you, long time no see. hope the family is doing well');
  await expect(page.getByText("This doesn't look like a project request.").first()).toBeVisible();
});

test('E5 API error → quick mode → try again → full results', async ({ page }) => {
  await page.route('**/api/analyze', (route) => route.fulfill({ status: 500, body: '{}' }));
  await analyse(page, REQUEST);
  await expect(page.getByText('Quick mode').first()).toBeVisible();
  await expect(page.getByText(COUNTS)).toBeVisible();
  await page.unroute('**/api/analyze');
  await page.getByRole('button', { name: 'Try full analysis again' }).click();
  await expect(page.getByText(COUNTS)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try full analysis again' })).toHaveCount(0);
});

test('E6 client mode → answer → improved request', async ({ page }) => {
  await page.goto('/app');
  await page.getByText('Checking my own request').click();
  await page.getByRole('textbox', { name: "The client's request" }).fill(REQUEST);
  await visible(page, /^Analyse request/).click();
  await expect(page.getByText(COUNTS)).toBeVisible();
  await expectNoSideScroll(page);
  await visible(page, /^Improve my request/).click();
  await expect(page.getByRole('heading', { name: 'Improve your request', level: 1 })).toBeVisible();
  const firstOption = page.getByRole('group').first().getByRole('button').first();
  const answer = (await firstOption.textContent())?.trim() ?? '';
  await firstOption.click();
  const preview = page.locator('pre');
  await expect(preview).toContainText('More details:');
  await expect(preview).toContainText(answer);
  await expect(preview).toContainText('yoga studio in Pune');
});

test('E7 briefs persist; delete with undo; delete all', async ({ page }) => {
  await analyse(page, REQUEST);
  await expect(page.getByText(COUNTS)).toBeVisible();
  const url = page.url();
  await page.waitForTimeout(800); // autosave runs 400 ms after a change
  await page.reload();
  await expect(page).toHaveURL(url);
  await expect(page.getByText(COUNTS)).toBeVisible();

  await page.goto('/app/briefs');
  const cards = page.locator('main li article');
  await expect(cards).toHaveCount(1);
  await page.getByRole('button', { name: /^Actions for/ }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(cards).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(cards).toHaveCount(1);

  await page.goto('/app/settings?tab=privacy');
  await page.getByRole('button', { name: 'Delete all my data' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('DELETE');
  await dialog.getByRole('button', { name: 'Delete all my data' }).click();
  // Deleting takes a moment: leaving the page before it says so can cut it short.
  await expect(page.getByText('All your data on this device was deleted.')).toBeVisible();
  await page.goto('/app/briefs');
  await expect(page.getByText('No briefs yet')).toBeVisible();
});

test('E8 share link: create → client page → revoke → expired', async ({ page, context }) => {
  await page.goto('/app/brief/sample-modern-website');
  await visible(page, /^Share( link)?$/).click();
  await page.getByRole('button', { name: 'Create link' }).click();
  const link = page.getByRole('textbox', { name: 'Share link' });
  await expect(link).toHaveValue(/\/s\/[A-Za-z0-9_-]{12}$/);
  const url = await link.inputValue();

  const reader = await context.newPage();
  await reader.goto(url);
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('Website brief');
  // The only controls are the answers to the open questions.
  await expect(reader.locator('input:not([type="radio"]), textarea, select')).toHaveCount(0);
  await expect(reader.getByRole('button', { name: 'Send answers' })).toBeDisabled();
  // Links carry the client version: open questions and a next step, none of the freelancer's working.
  await expect(reader.getByRole('heading', { name: 'Before I can quote' })).toBeVisible();
  await expect(reader.getByText(/Not ready to quote|My notes|\d of 4/)).toHaveCount(0);

  await page.getByRole('button', { name: 'Revoke link' }).click();
  await expect(page.getByRole('button', { name: 'Create link' })).toBeVisible();
  await reader.reload();
  await expect(reader.getByText('This link has expired.').first()).toBeVisible();
});

test('E14 client answers through the link → review → apply → quotes → undo', async ({
  page,
  context,
}) => {
  await page.goto('/app/brief/sample-modern-website');
  await visible(page, /^Share( link)?$/).click();
  await page.getByRole('button', { name: 'Create link' }).click();
  const link = page.getByRole('textbox', { name: 'Share link' });
  await expect(link).toHaveValue(/\/s\/[A-Za-z0-9_-]{12}$/);
  await expect(page.getByRole('link', { name: 'Send on WhatsApp' })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/\?text=.+%2Fs%2F[A-Za-z0-9_-]{12}$/,
  );
  const url = await link.inputValue();

  // The client answers two questions on their phone or laptop.
  const client = await context.newPage();
  await client.goto(url);
  await expect(client.getByText('7 questions for you')).toBeVisible();
  await client.waitForTimeout(800); // entrance animations settle before contrast is measured
  const axe = await new AxeBuilder({ page: client }).analyze();
  expect(
    axe.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => v.id),
  ).toEqual([]);
  // Each option is a radio button drawn as a chip: people tap the chip.
  await client.locator('label', { hasText: /^Within a month$/ }).click();
  await client.locator('label', { hasText: /^₹10,000–25,000$/ }).click();
  await expect(client.getByRole('radio', { name: 'Within a month' })).toBeChecked();
  await expect(client.getByText('2 of 7 answered')).toBeVisible();
  await client.getByRole('button', { name: 'Send answers' }).click();
  await expect(client.getByText('Thanks, your answers were sent.').first()).toBeVisible();
  await client.reload();
  await expect(client.getByRole('radio', { name: 'Within a month' })).toBeChecked();

  // Back on the brief: the answers arrive (checked on open, on focus and every 30 s).
  await page.reload();
  await expect(page.getByText(/Your client answered 2 of 7 questions/)).toBeVisible();
  await page.getByRole('button', { name: 'Review answers' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('What changes: Added: Budget: ₹10,000–25,000')).toBeVisible();
  await dialog.getByRole('button', { name: 'Apply all 2' }).click();
  await expect(page.getByText('Applied 2 answers')).toBeVisible();
  await expect(page.getByText(/answered 2 of 7/)).toHaveCount(0);

  // Each answer is now a Confirmed point quoting the client's words.
  await page.getByRole('tab', { name: /^Requirements/ }).click();
  await expect(page.getByText('Budget: ₹10,000–25,000')).toBeVisible();
  await expect(page.getByText('Deadline: Within a month')).toBeVisible();
  await expect(page.getByText('Their answer:')).toHaveCount(2);

  // Changes are listed under More, each with Undo; undoing brings the answer back as new.
  await page.getByRole('tab', { name: /^More/ }).click();
  await page.getByRole('button', { name: 'Undo: Added: Budget: ₹10,000–25,000' }).click();
  await expect(page.getByText('Change undone')).toBeVisible();
  await expect(page.getByText(/Your client answered 2 of 7 questions/)).toBeVisible();
  await expect(page.getByText("1 answer isn't in the brief yet.")).toBeVisible();
});

/** A silent WAV of `seconds`, so the player can seek (the mock API transcribes any audio the same way). */
function silentWav(seconds: number): Buffer {
  const rate = 8000;
  const samples = rate * seconds;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  return wav;
}
/** A 1×1 PNG (the mock API reads every screenshot as the same chat). */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test('E15 voice note: consent first → transcript → quotes play their moment', async ({
  page,
}, info) => {
  const uploads: string[] = [];
  page.on('request', (r) => r.url().includes('/api/transcribe') && uploads.push(r.url()));
  await page.goto('/app');
  await page.getByRole('button', { name: 'Voice note or screenshots' }).click();
  // A WhatsApp voice note, which browsers often hand over with no type.
  await page
    .getByLabel('Choose files')
    .setInputFiles({ name: 'PTT-20261209-WA0003.opus', mimeType: '', buffer: silentWav(22) });
  await expect(page.getByRole('heading', { name: 'Send this to be read?' })).toBeVisible();
  await expect(page.getByText(/transcribed by Groq/)).toBeVisible();
  expect(uploads, 'nothing is sent before the user agrees').toEqual([]);
  await page.getByRole('button', { name: 'Send and read' }).click();
  await expect(page).toHaveURL(/\/app\/review\//);
  await expect(page.getByText(COUNTS)).toBeVisible();
  expect(uploads).toHaveLength(1);

  // The deadline in the voice note ("agle hafte tak") is put to the client as a date.
  await page.getByRole('tab', { name: /^Unclear/ }).click();
  await expect(page.getByText(/^Deadline: agle hafte/i).first()).toBeVisible();

  if (info.project.name === 'desktop') {
    const player = page.locator('aside audio');
    await expect(page.getByText("The client's voice note")).toBeVisible();
    await page.getByRole('button', { name: 'Play from 0:12' }).first().click();
    await expect
      .poll(() => player.evaluate((a: HTMLAudioElement) => Math.round(a.currentTime)))
      .toBe(13);
  } else {
    await page.getByRole('button', { name: /View full/ }).click();
    await expect(page.getByRole('dialog').locator('audio')).toBeVisible();
  }
});

test('E17 the voice-note example plays from its moments', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'the player sits beside the text on desktop');
  await page.goto('/app/examples');
  await page.getByRole('link', { name: /Voice note: candle store/ }).click();
  await expect(page.getByText(COUNTS)).toBeVisible();
  const player = page.locator('aside audio');
  await expect
    .poll(() => player.evaluate((a: HTMLAudioElement) => Math.round(a.duration || 0)))
    .toBe(22);
  await page.getByRole('button', { name: 'Play from 0:14' }).click();
  await expect
    .poll(() => player.evaluate((a: HTMLAudioElement) => Math.floor(a.currentTime)))
    .toBeGreaterThanOrEqual(14);
});

test('E16 screenshots: consent → which side is the client → bubbles outlined from quotes', async ({
  page,
}, info) => {
  const uploads: string[] = [];
  page.on('request', (r) => r.url().includes('/api/read-screenshot') && uploads.push(r.url()));
  await page.goto('/app');
  await page.getByRole('button', { name: 'Voice note or screenshots' }).click();
  await page.getByLabel('Choose files').setInputFiles([
    { name: 'Screenshot 1.png', mimeType: 'image/png', buffer: PNG },
    { name: 'Screenshot 2.png', mimeType: 'image/png', buffer: PNG },
  ]);
  await expect(page.getByRole('img', { name: 'Screenshot 2' })).toBeVisible();
  await expect(page.getByText("The client's messages are on the")).toBeVisible();
  expect(uploads).toEqual([]);
  await page.getByRole('button', { name: 'Send and read' }).click();
  await expect(page).toHaveURL(/\/app\/review\//);
  await expect(page.getByText(COUNTS)).toBeVisible();
  expect(uploads).toHaveLength(2);
  // Overlapping screenshots are read once; the left bubbles are the client's.
  await expect(page.getByText(/Budget: around 5,000|Budget: 5k|around 5k/).first()).toBeVisible();
  const original = page.locator('aside').first();
  await expect(original.getByText('Sure! Any style in mind?')).toBeVisible();
  await expect(original.getByText('Something modern and premium', { exact: false })).toHaveCount(1);
  // Tapping a message's screenshot marker outlines its bubble.
  const panel = info.project.name === 'desktop' ? original : page.getByRole('dialog');
  if (info.project.name !== 'desktop')
    await page.getByRole('button', { name: /View full/ }).click();
  await expect(panel.getByRole('img', { name: 'Screenshot 1' })).toBeVisible();
  await panel.getByRole('button', { name: 'Show in screenshot 1' }).nth(2).click();
  await expect(panel.locator('span.ring-accent')).toHaveCount(1);
});

test('E18 Trust report: a run from CI, every measure against its target, and "Not useful" counted', async ({
  page,
  request,
}, info) => {
  // What CI posts after an eval (the e2e API accepts this test token).
  const posted = await request.post('http://localhost:8788/api/trust/runs', {
    headers: { Authorization: 'Bearer e2e-trust-token-for-tests-only' },
    data: {
      at: new Date().toISOString(),
      commit: '0696217',
      engineVersion: '0.2.0',
      ai: 'gemini',
      cases: 60,
      metrics: [
        {
          key: 'quotes_verified',
          label: 'Quotes verified against the text',
          value: 100,
          unit: 'percent',
          hit: 214,
          total: 214,
          target: '100%',
          pass: true,
        },
        {
          key: 'band_match',
          label: 'Readiness band as labelled',
          value: 75,
          unit: 'percent',
          hit: 27,
          total: 36,
          target: '≥ 80%',
          pass: false,
        },
      ],
      rows: [
        {
          id: 'modern-website',
          group: 'sample',
          engineMode: 'full',
          ms: 5200,
          passed: true,
          failures: [],
        },
      ],
    },
  });
  expect(posted.status()).toBe(201);
  const refused = await request.post('http://localhost:8788/api/trust/runs', {
    headers: { Authorization: 'Bearer wrong' },
    data: {},
  });
  expect(refused.status()).toBe(401);

  await page.goto('/');
  await page.getByRole('link', { name: 'Trust report' }).click();
  await expect(page).toHaveURL(/\/trust$/);
  await expect(
    page.getByRole('heading', { name: /Latest run: \d+ of \d+ targets met/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('row', { name: /Readiness band as labelled .* Below target/ }).first(),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'How we measure' })).toBeVisible();

  // "Not useful" on Review (the aids sit beside the piles on desktop).
  if (info.project.name !== 'desktop') return;
  await page.goto('/app/review/sample-modern-website');
  await page.getByText('Loaded words', { exact: true }).click();
  await page.getByRole('button', { name: /^Not useful: hide “modern”/ }).click();
  await expect(page.getByText('Hidden in this brief.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Not useful: hide “modern”/ })).toHaveCount(0);
  await page.goto('/trust');
  await expect(page.getByText('A word that means different things')).toBeVisible();
});

test('E19 live call: consent → live transcript → ask next → mark a line as yours → brief', async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(['microphone']);
  // Short chunks, so the test doesn't wait 10 seconds per chunk.
  await page.addInitScript(() => localStorage.setItem('briefready:call-chunk-ms', '2000'));
  await page.goto('/app');
  await page.getByRole('link', { name: 'Live call' }).click();
  await expect(page).toHaveURL(/\/app\/call$/);
  const start = page.getByRole('button', { name: 'Start listening' });
  await expect(start).toBeDisabled();
  await page
    .getByText('The other person knows the call is being transcribed', { exact: false })
    .click();
  await start.click();
  await expect(page.getByRole('heading', { name: /^Listening · \d+:\d\d$/ })).toBeVisible();

  // The stand-in API transcribes each chunk as a Hinglish bakery request.
  const first = page.getByRole('button', { name: /^Client, 0:0\d: Hi bhaiya/ }).first();
  await expect(first).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/\d+ confirmed · \d+ unclear · \d+ missing/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ask next' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Topics' }).getByText('Budget')).toBeVisible();
  await first.click();
  await expect(page.getByRole('button', { name: /^You, 0:0\d: Hi bhaiya/ }).first()).toBeVisible();

  await page
    .getByRole('button', { name: 'End call and build the brief' })
    .locator('visible=true')
    .click();
  await expect(page).toHaveURL(/\/app\/review\//, { timeout: 40_000 });
  await expect(page.getByText(COUNTS)).toBeVisible();
  if (info.project.name === 'desktop') {
    await expect(page.locator('aside audio')).toBeVisible();
  }
});

test('E20 scope-creep guard: agree → new message → new and changed → polite reply → version 2', async ({
  page,
}) => {
  await analyse(page, REQUEST);
  await expect(page.getByText(COUNTS)).toBeVisible();
  await visible(page, /^Build brief/).click();
  await page.getByRole('tab', { name: /^Scope/ }).click();
  await page.getByRole('button', { name: 'Mark scope as agreed' }).click();
  await expect(page.getByText(/^Agreed on .* · version 1 ·/)).toBeVisible();

  await page.getByRole('button', { name: 'New message from the client?' }).click();
  const sheet = page.getByRole('dialog');
  await sheet
    .getByRole('textbox', { name: "The client's new message" })
    .fill('Can we also add an online shop for yoga mats? And the budget can go up to 30k.');
  await sheet.getByRole('button', { name: 'Check against the agreed scope' }).click();
  await expect(sheet.getByRole('heading', { name: /^New: \d+ change request/ })).toBeVisible();
  await expect(sheet.getByRole('heading', { name: /^Changed: 1 value/ })).toBeVisible();
  await expect(sheet.getByText(/^Agreed before: .*20k/i)).toBeVisible();
  const reply = sheet.getByRole('textbox', { name: /Your reply/ });
  await expect(reply).toHaveValue(/updated quote and timeline/);
  // The reply quotes the client; it never names a price of its own.
  expect(await reply.inputValue()).not.toMatch(/₹|\b(?!30k)\d+k\b/);
  await expectNoSideScroll(page);
  await sheet.getByRole('button', { name: 'Accept as version 2' }).click();
  await expect(page.getByText(/^Agreed on .* · version 2 ·/)).toBeVisible();
  await page.getByText(/^Version history/).click();
  await expect(page.getByText(/^Version 2: Changes accepted from a message/)).toBeVisible();
});

/** Serious or critical accessibility problems on the page as it is now. */
async function seriousAxe(page: Page): Promise<string[]> {
  await page.waitForTimeout(1000); // entrance animations settle before contrast is measured
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

test('E21 Hindi interface: header switch → Hindi everywhere, kept after reload → back to English', async ({
  page,
}, info) => {
  await page.goto('/app');
  await page.getByRole('button', { name: 'Switch to हिन्दी' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.getByRole('textbox', { name: 'क्लाइंट की रिक्वेस्ट' })).toBeVisible();
  expect(await seriousAxe(page)).toEqual([]);

  // Kept on this device: a reload opens in Hindi straight away.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('क्लाइंट की रिक्वेस्ट पेस्ट करें');

  // Later screens (their strings load with them) and the review of a sample.
  await page.goto('/app/review/sample-modern-website');
  await expect(page.getByText(/पक्का \d+ · तय नहीं \d+ · बाकी \d+/).first()).toBeVisible();
  expect(await seriousAxe(page)).toEqual([]);
  if (info.project.name !== 'desktop') await expectNoSideScroll(page);
  await page.goto('/app/settings?tab=preferences');
  await expect(page.getByRole('radio', { name: 'हिन्दी' }).first()).toBeChecked();
  expect(await seriousAxe(page)).toEqual([]);
  if (info.project.name !== 'desktop') await expectNoSideScroll(page);

  await page.getByRole('button', { name: 'भाषा बदलें: English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
});

test('E22 Hindi client copy: client view → link → the client answers in Hindi → applied in English', async ({
  page,
  context,
}, info) => {
  await page.goto('/app/brief/sample-modern-website');
  await page.getByText('Client view', { exact: true }).click();
  await page.locator('label', { hasText: /^हिन्दी$/ }).click();
  const doc = page.locator('main article');
  await expect(doc.getByRole('heading', { level: 1 })).toHaveText('वेबसाइट का ब्रीफ़');
  await page.getByRole('tab', { name: /^Before I can quote/ }).click();
  await expect(doc.getByRole('heading', { name: 'कोटेशन से पहले' })).toBeVisible();
  // The app itself stays in English.
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  if (info.project.name === 'desktop') {
    await page.getByRole('button', { name: /Export PDF/ }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: /^Client copy/ }).click();
    expect(statSync(await (await download).path()).size).toBeGreaterThan(10_000);
  }

  await visible(page, /^Share( link)?$/).click();
  await page.getByRole('button', { name: 'Create link' }).click();
  const link = page.getByRole('textbox', { name: 'Share link' });
  await expect(link).toHaveValue(/\/s\/[A-Za-z0-9_-]{12}$/);
  const url = await link.inputValue();

  // The client's page speaks the brief's language.
  const client = await context.newPage();
  await client.goto(url);
  await expect(client.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(client.getByText('आपके लिए 7 सवाल')).toBeVisible();
  expect(await seriousAxe(client)).toEqual([]);
  await client.locator('label', { hasText: /^एक महीने के अंदर$/ }).click();
  await client.locator('label', { hasText: /^₹10,000–25,000$/ }).click();
  await expect(client.getByText('7 में से 2 के जवाब')).toBeVisible();
  await client.getByRole('button', { name: 'जवाब भेजें' }).click();
  await expect(client.getByText('धन्यवाद, आपके जवाब भेज दिए गए।').first()).toBeVisible();

  // Back in the (English) brief: the Hindi picks apply as the same options, quoting the client's words.
  await page.reload();
  await page.getByRole('button', { name: 'Review answers' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Apply all 2' }).click();
  await expect(page.getByText('Applied 2 answers')).toBeVisible();
  await page.getByText('Edit brief', { exact: true }).click();
  await page.getByRole('tab', { name: /^Requirements/ }).click();
  await expect(page.getByText('Deadline: Within a month')).toBeVisible();
  await expect(page.getByText('Budget: ₹10,000–25,000')).toBeVisible();
  await expect(page.getByText('“एक महीने के अंदर”').first()).toBeVisible();
});

test('E9 PDF export asks which copy, and downloads both', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'phones hand the file to the share sheet');
  await page.goto('/app/brief/sample-bakery-hinglish');
  for (const [choice, name] of [
    [/^Client copy/, /^briefready-.+-\d{4}-\d{2}-\d{2}\.pdf$/],
    [/^My copy/, /-my-notes\.pdf$/],
  ] as const) {
    await page.getByRole('button', { name: /Export PDF/ }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: choice }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(name);
    expect(statSync(await file.path()).size).toBeGreaterThan(10_000);
  }
});

test('E13 client view: what the client gets, with an editable next step', async ({ page }) => {
  await page.goto('/app/brief/sample-bakery-hinglish');
  await page.getByText('Client view', { exact: true }).click();
  const doc = page.locator('main article');
  await expect(doc.getByText(/Not ready to quote|\d of 4|Assumption/)).toHaveCount(0);
  await page.getByRole('tab', { name: /^Before I can quote/ }).click();
  await expect(doc.getByRole('heading', { name: 'Before I can quote' })).toBeVisible();
  await page.getByRole('tab', { name: /^Sign-off and next step/ }).click();
  await expect(doc.getByRole('heading', { name: 'Sign-off' })).toBeVisible();
  const next = page.getByRole('textbox', { name: /Next step/ });
  await next.fill('Reply by Friday and I will send a quote.');
  await doc.getByRole('heading', { level: 1 }).click();
  await page.getByText('Edit brief', { exact: true }).click();
  await page.getByText('Client view', { exact: true }).click();
  await page.getByRole('tab', { name: /^Sign-off and next step/ }).click();
  await expect(page.getByRole('textbox', { name: /Next step/ })).toHaveValue(
    'Reply by Friday and I will send a quote.',
  );
});

test('E10 404 page and keyboard shortcuts', async ({ page }, info) => {
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { name: 'This page wandered off.' })).toBeVisible();
  test.skip(info.project.name !== 'desktop', 'keyboard shortcuts are for desktop');
  await page.goto('/app/review/sample-modern-website');
  await expect(page.getByText(COUNTS)).toBeVisible();
  await page.keyboard.press('2');
  await expect(page.getByRole('tab', { name: /^Unclear/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

const ROUTES = [
  '/',
  '/app',
  '/app/review/sample-modern-website',
  '/app/brief/sample-modern-website',
  '/app/briefs',
  '/app/examples',
  '/app/settings',
  '/privacy',
  '/trust',
  '/extension',
  '/no-such-page',
];
for (const route of ROUTES) {
  test(`E11 accessibility: ${route}`, async ({ page }) => {
    await page.goto(route);
    // Not "networkidle": the app keeps a request open while it wakes the API.
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    // Each page names itself as canonical, not the landing page.
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(new URL(canonical!).pathname).toBe(route);
    await page.waitForTimeout(1200); // entrance animations settle before contrast is measured
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    expect(serious).toEqual([]);
  });
}

test('E12 nothing scrolls sideways on phones', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'phones only');
  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await expectNoSideScroll(page);
  }
});
