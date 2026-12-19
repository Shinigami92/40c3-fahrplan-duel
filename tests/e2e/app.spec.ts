import { readFile } from 'node:fs/promises';
import { duelPair, expect, pickLeft, test, useFixtureData } from './fixtures.ts';

test('start page shows the schedule and best matches', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Two talks, one slot. You pick.');
  await expect(page.getByText(/^59 events from the 40C3 Fahrplan and hub/)).toBeVisible();
  await expect(page.locator('section', { hasText: 'Your best matches' }).locator('ol > li')).toHaveCount(5);
  await expect(page.getByRole('button', { name: /^Start comparing · about \d+ clash/ })).toBeEnabled();
});

test('compare talks, see the plan, keep it across reloads', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Start comparing/ }).click();
  await expect(page).toHaveURL(/#\/duel$/);
  await expect(page.getByRole('article')).toHaveCount(2);

  const winner = (await page.locator('#duel-a').innerText()).trim();
  await pickLeft(page);

  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your plan');
  await expect(page.getByText(winner, { exact: true }).first()).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your plan');
  await expect(page.getByText(winner, { exact: true }).first()).toBeVisible();
  await page.goto('./');
  await expect(page.locator('span', { has: page.locator('b'), hasText: 'decisions so far' })).toHaveText('1 decisions so far');
});

test('undo takes back the last decision', async ({ page }) => {
  await page.goto('./#/duel');
  const undo = page.getByRole('button', { name: 'Undo last decision' });
  await expect(undo).toBeDisabled();
  const first = await duelPair(page);
  await page.getByRole('button', { name: 'Neither' }).click();
  await expect.poll(() => duelPair(page)).not.toBe(first);
  await undo.click();
  await expect.poll(() => duelPair(page)).toBe(first);
  await expect(undo).toBeDisabled();
});

test('talk details open and close', async ({ page }) => {
  await page.goto('./');
  const best = page.locator('section', { hasText: 'Your best matches' }).locator('ol > li button').first();
  const title = (await best.locator('span').first().innerText()).trim();
  await best.click();
  const sheet = page.getByRole('dialog', { name: title });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('heading', { name: title })).toBeVisible();
  await expect(sheet.getByRole('link', { name: /^Open in the (Fahrplan|hub)/ })).toHaveAttribute('href', /^https:\/\//);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
});

test('language switch is remembered', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /Auf Deutsch umschalten/ }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zwei Talks, ein Slot. Du entscheidest.');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await page.getByRole('button', { name: /Switch to English/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Two talks, one slot. You pick.');
});

test('calendar export contains the planned talks', async ({ page }) => {
  await page.goto('./#/plan');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download .ics' }).click();
  const file = await (await download).path();
  const ics = await readFile(file, 'utf8');
  expect(ics).toMatch(/^BEGIN:VCALENDAR/);
  expect(ics.match(/BEGIN:VEVENT/g)?.length ?? 0).toBeGreaterThan(0);
  expect(ics).toMatch(/END:VCALENDAR\s*$/);
});

test('a share link adds a friend in another browser', async ({ page, browser, now }) => {
  await page.goto('./#/duel');
  await pickLeft(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: /^Share/ }).click();
  const share = page.getByRole('dialog', { name: 'Share & import' });
  const codeBox = share.getByLabel('Your share code');
  await expect(codeBox).not.toHaveValue('');
  const anonymous = await codeBox.inputValue();
  await share.getByLabel('Your name for friends').fill('Robin');
  // the code is regenerated with the name
  await expect(codeBox).not.toHaveValue(anonymous);
  const code = await codeBox.inputValue();

  const other = await browser.newContext();
  const friend = await other.newPage();
  const errors = await useFixtureData(friend, now);
  await friend.goto(`./#/import/${code}`);
  const dialog = friend.getByRole('dialog', { name: 'Share & import' });
  await expect(dialog.getByText('Robin’s plan')).toBeVisible();
  await expect(dialog.getByLabel('Friend’s name')).toHaveValue('Robin');
  await dialog.getByRole('button', { name: 'Add as friend' }).click();
  await expect(dialog.getByRole('listitem').filter({ hasText: /^Robin · \d+ talks/ })).toBeVisible();
  expect(errors).toEqual([]);
  await other.close();
});
