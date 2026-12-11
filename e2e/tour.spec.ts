import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

/** The 90-second tour (Stage 18): every step on the real screens, on desktop and phones, and by keyboard. */

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(() => {
  expect(errors, 'uncaught errors in the page').toEqual([]);
});

/** The tour's card for a step, once that step's screen is ready. */
async function step(page: Page, name: string): Promise<Locator> {
  const card = page.getByRole('dialog', { name });
  await expect(card).toHaveAttribute('aria-busy', 'false');
  return card;
}
const next = (card: Locator) => card.getByRole('button', { name: /^(Next|Apply all)$/ }).click();
const gauge = (page: Page, score: number) =>
  page
    .getByRole('img', { name: new RegExp(`^Readiness ${score} out of 100`) })
    .locator('visible=true')
    .first();

test('E23 the 90-second tour: landing → every step on the real screens → your own request', async ({
  page,
}) => {
  const ai: string[] = [];
  page.on('request', (request) => {
    if (/\/api\/(analyze|transcribe|read-screenshot)/.test(request.url())) ai.push(request.url());
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Take the 90-second tour' }).click();

  let card = await step(page, 'Three piles, sorted for you');
  await expect(page).toHaveURL(/\/app\/review\/sample-gym-app$/);
  await expect(card).toContainText('Step 1 of 8');
  await expect(card.getByRole('button', { name: 'Next' })).toBeFocused();
  const axe = await new AxeBuilder({ page }).analyze();
  expect(
    axe.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => v.id),
  ).toEqual([]);

  await next(card);
  card = await step(page, 'Every point quotes the client');
  await expect(page.locator('[role="tabpanel"] [id^="point-"]').first()).toContainText(
    'We want an app for our gym',
  );
  await next(card);
  card = await step(page, 'Four readers, two meanings');
  await expect(card).toContainText('On “something like Cult.fit” they split 2–2.');
  await expect(page.getByRole('tab', { name: /^Unclear/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await next(card);
  card = await step(page, 'From review to brief');
  await expect(page).toHaveURL(/\/app\/brief\/sample-gym-app$/);
  await next(card);
  card = await step(page, 'What your client sees');
  await expect(page.getByRole('radio', { name: 'Client view' })).toBeChecked();

  await next(card);
  card = await step(page, 'Your client answers');
  await expect(page.getByText(/^Your client answered 4 of 7 questions/)).toBeVisible();
  await next(card);
  card = await step(page, 'See what each answer changes');
  await expect(page.getByRole('dialog', { name: "Your client's answers" })).toContainText(
    'Readiness 27 → 51',
  );
  await expect(card.getByRole('button', { name: 'Apply all' })).toBeVisible();
  await next(card);
  card = await step(page, 'Readiness goes up');
  await expect(card).toContainText('readiness went from 27 to 51');
  // Applied with the card up: the gauge counts up to the new score.
  await expect(gauge(page, 51)).toBeVisible();

  await next(card);
  card = await step(page, 'Agree the scope once');
  await expect(page.getByText(/^Agreed on .+ · version 1 · \d+ items$/)).toBeVisible();
  await next(card);
  card = await step(page, 'Catch scope creep, politely');
  const check = page.getByRole('dialog', { name: 'Check a new message' });
  await expect(check).toContainText('New: 1 change request');
  await expect(check).toContainText('Changed: 1 value');
  await expect(check).toContainText("the tour doesn't call the AI");

  await next(card);
  card = await step(page, 'Or brief it on a call');
  await expect(page).toHaveURL(/\/app\/call$/);
  await expect(page.getByRole('checkbox')).not.toBeChecked();
  await next(card);
  card = await step(page, 'Checked in the open');
  await expect(page).toHaveURL(/\/trust$/);
  await next(card);
  card = await step(page, "That's BriefReady");
  await card.getByRole('button', { name: 'Try it with your own request' }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.locator('[data-tour-card]')).toHaveCount(0);
  expect(ai, 'the tour never calls the AI').toEqual([]);
  // The example is back as it ships: no answers in, nothing waiting.
  await page.getByRole('button', { name: 'Gym app' }).click();
  await expect(page).toHaveURL(/\/app\/review\/sample-gym-app$/);
  await expect(gauge(page, 27)).toBeVisible();
  await expect(page.getByText(/^Your client answered/)).toHaveCount(0);
});

test('E24 the tour by keyboard (from a ?tour=1 link): arrows, Back, Tab stays in, Esc leaves and tidies up', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'keyboard flow, checked once');
  await page.goto('/app?tour=1');
  let card = await step(page, 'Three piles, sorted for you');
  await expect(card.getByRole('button', { name: 'Next' })).toBeFocused();
  // The page's own shortcuts don't run under the tour ("2" would open the Unclear pile).
  await page.keyboard.press('2');
  await expect(page.getByRole('tab', { name: /^Confirmed/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  // Enter presses Next; the arrows move on.
  await page.keyboard.press('Enter');
  card = await step(page, 'Every point quotes the client');
  for (const name of [
    'Four readers, two meanings',
    'From review to brief',
    'What your client sees',
    'Your client answers',
    'See what each answer changes',
    'Readiness goes up',
  ]) {
    await page.keyboard.press('ArrowRight');
    card = await step(page, name);
  }
  await expect(gauge(page, 51)).toBeVisible();

  // Back to the answers: they're waiting again, as they were at that step.
  await page.keyboard.press('ArrowLeft');
  card = await step(page, 'See what each answer changes');
  await expect(page.getByRole('dialog', { name: "Your client's answers" })).toContainText(
    'Readiness 27 → 51',
  );
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab');
    expect(
      await page.evaluate(() =>
        document.querySelector('[data-tour-card]')?.contains(document.activeElement),
      ),
    ).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(page.locator('[data-tour-card]')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(/^Your client answered/)).toHaveCount(0);
  await expect(gauge(page, 27)).toBeVisible();
  // The page is yours again.
  await page.getByText('Client view', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Client view' })).toBeChecked();
});
