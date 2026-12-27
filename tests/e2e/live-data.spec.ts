import { readFileSync } from 'node:fs';
import { expect, live as test, pickLeft } from './fixtures.ts';

/**
 * Smoke test with the real public/data, as it will be deployed: the data checker (scripts/check-data.ts)
 * looks at the files, this makes sure the app can actually use them.
 */
const { events } = JSON.parse(readFileSync(new URL('../../public/data/schedule.json', import.meta.url), 'utf8')) as { events: { day: number }[] };
const days = [...new Set(events.map((e) => e.day))].sort();

// Before the congress, whatever day it is: afterwards there are no clashes left to compare, and deploys would fail.
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-20T10:00:00+01:00')));

test('the app loads the real schedule', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Two talks, one slot. You pick.');
  await expect(page.getByText(new RegExp(`^${events.length} events from the 40C3 Fahrplan and hub`))).toBeVisible();
  await expect(page.locator('section', { hasText: 'Your best matches' }).locator('ol > li')).toHaveCount(5);
  await expect(page.getByRole('group', { name: 'Days' }).getByRole('button')).toHaveCount(days.length);
});

test('comparing and planning work with the real schedule', async ({ page }) => {
  await page.goto('./#/duel');
  await expect(page.getByRole('article')).toHaveCount(2);
  await page.locator('#duel-a').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await pickLeft(page);
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your plan');
  for (const d of days) await expect(page.getByRole('heading', { level: 2, name: new RegExp(`^Day ${d} · `) })).toBeVisible();
});
