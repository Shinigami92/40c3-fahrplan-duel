import { test as base, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export { expect };

const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

/** Fails the test on uncaught errors, console errors and failed requests (e.g. a missing speaker photo). */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (msg) => msg.type() === 'error' && errors.push(`console: ${msg.text()}`));
  page.on('response', (r) => r.status() >= 400 && errors.push(`HTTP ${r.status()} ${r.url()}`));
  return errors;
}

/** The app with the real schedule from public/data, as deployed. */
export const live = base.extend({
  page: async ({ page }, use) => {
    const errors = watchErrors(page);
    await use(page);
    expect(errors, 'errors while the page was open').toEqual([]);
  },
});

/**
 * The app with the frozen schedule in tests/fixtures and a fixed clock, so results and screenshots
 * do not change with every schedule refresh. Set `now` with test.use() to see the app during the congress.
 */
export const test = base.extend<{ now: string }>({
  now: ['2026-12-20T10:00:00+01:00', { option: true }],
  page: async ({ page, now }, use) => {
    const errors = await useFixtureData(page, now);
    await use(page);
    expect(errors, 'errors while the page was open').toEqual([]);
  },
});

/** Frozen schedule and clock for a page; for pages of extra browser contexts. Returns the errors seen so far. */
export async function useFixtureData(page: Page, now: string) {
  const errors = watchErrors(page);
  await page.clock.setFixedTime(new Date(now));
  await page.route('**/data/schedule.json', (r) => r.fulfill({ path: fixture('schedule.json') }));
  await page.route('**/data/tags.json', (r) => r.fulfill({ path: fixture('tags.json') }));
  return errors;
}

/** The titles of the two talks in the current duel. */
export const duelPair = (page: Page) => page.locator('#duel-a, #duel-b').allInnerTexts().then((t) => t.join(' vs '));

/** Picks the left talk and waits for the next duel (the winner may stay on screen for it). */
export async function pickLeft(page: Page) {
  const before = await duelPair(page);
  await page.getByRole('button', { name: /^This one/ }).first().click();
  await expect.poll(() => duelPair(page)).not.toBe(before);
}

interface SeedState {
  dec?: object[];
  pin?: string[];
  opt?: string[];
  set?: object;
}
/** Starts the app with saved decisions, planned talks and friends (missing fields get their defaults). Kept on reload. */
export const seed = (page: Page, state: SeedState, friends: { id: string; name: string; added: string; state: SeedState }[] = []) =>
  page.addInitScript(
    (saved) => {
      if (!localStorage.getItem('40c3-duel-v2')) localStorage.setItem('40c3-duel-v2', saved);
    },
    JSON.stringify({ state, name: '', id: 'device-1234', friends }),
  );
