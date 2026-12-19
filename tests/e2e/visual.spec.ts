import { expect, pickLeft, test } from './fixtures.ts';

// Rendering differs between operating systems; the reference screenshots are made on Linux in the Playwright
// Docker image (CI, or `pnpm test:docker` locally). Update them with `pnpm test:docker --update-snapshots`.
test.skip(process.platform !== 'linux', 'screenshots are compared on Linux only: run pnpm test:docker');

test('start page', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('section', { hasText: 'Your best matches' }).locator('ol > li')).toHaveCount(5);
  await expect(page).toHaveScreenshot('start.png', { fullPage: true });
});

test('duel', async ({ page }) => {
  await page.goto('./#/duel');
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page).toHaveScreenshot('duel.png');
});

test('talk details', async ({ page }) => {
  await page.goto('./#/duel');
  await page.locator('#duel-a').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page).toHaveScreenshot('talk.png');
});

test('plan', async ({ page }) => {
  await page.goto('./#/duel');
  for (let i = 0; i < 3; i++) await pickLeft(page);
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your plan');
  await expect(page).toHaveScreenshot('plan.png', { fullPage: true });
});

test.describe('during the congress', () => {
  test.use({ now: '2026-12-28T11:20:00+01:00' });

  test('plan with talks running now', async ({ page }) => {
    await page.goto('./#/plan');
    await expect(page.getByRole('heading', { name: 'Right now' })).toBeVisible();
    await expect(page).toHaveScreenshot('plan-live.png');
  });
});
