import type { Page } from '@playwright/test';
import { expect, seed, test } from './fixtures.ts';

/** Features for the days of the congress itself. Talks below are from tests/fixtures/schedule.json. */
const OPENING = '40c3-2576-40c3-opening-ceremony'; // day 1, access, 11:00–11:30
const SIGNAL = '40c3-3955-they-can-t-stop-the-signal'; // day 1, access, 11:40–12:20
const BIKES = '40c3-3529-bikesharing-selber-hacken-der-esel-lauft'; // day 1, access, 12:35–13:15
const PUNK = '40c3-call-for-punk-3944-punk'; // day 1, Späti x Komona, 17:00–18:00
const SPYWARE = '40c3-3936-online-ads-and-mercenary-spyware-a-match-made-in-heaven'; // day 2, access, 11:00–11:40
const TELECOM = '40c3-2968-uncovering-global-exploitation-in-the-telecom-ecosystem'; // day 2, access, 11:55–12:35
const PHP = '40c3-3932-fixing-php2shell'; // day 2, access, 12:50–13:50
const KINDLE = '40c3-2607-an-open-book-the-security-of-the-amazon-kindle'; // day 2, fork, 13:25–14:05

const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const rightNow = (page: Page) => page.getByRole('region', { name: 'Right now' });
const day = (page: Page, n: number) => page.getByRole('region', { name: new RegExp(`^Day ${n} `) });

test.describe('opening the app', () => {
  test.use({ now: '2026-12-28T11:20:00+01:00' });

  test('starts on the plan when talks are chosen for today', async ({ page }) => {
    await seed(page, { pin: [SPYWARE] });
    await page.goto('./');
    await expect(h1(page)).toHaveText('Your plan');
    await expect(page).toHaveURL(/#\/plan$/);
    await expect(rightNow(page).getByText('Online Ads and Mercenary Spyware')).toBeVisible();
    // the settings are still reachable
    await page.getByRole('link', { name: '40C3 Duel' }).click();
    await expect(h1(page)).toHaveText('Two talks, one slot. You pick.');
  });

  test('starts on the settings for a new visitor', async ({ page }) => {
    await page.goto('./');
    await expect(h1(page)).toHaveText('Two talks, one slot. You pick.');
  });

  test('starts on the settings when nothing is planned today', async ({ page }) => {
    await seed(page, { dec: [{ out: OPENING }], set: { dayMax: { 2: 0 } } });
    await page.goto('./');
    await expect(h1(page)).toHaveText('Two talks, one slot. You pick.');
  });

  test('keeps links to other screens', async ({ page }) => {
    await seed(page, { pin: [SPYWARE] });
    await page.goto('./#/duel');
    await expect(page.getByRole('article')).toHaveCount(2);
    await expect(page).toHaveURL(/#\/duel$/);
  });

  test('keeps share links', async ({ page }) => {
    await seed(page, { pin: [SPYWARE] });
    await page.goto('./#/import/broken');
    await expect(page.getByRole('dialog', { name: 'Share & import' })).toBeVisible();
    await expect(page).toHaveURL(/#\/$/);
  });
});

test.describe('before the congress', () => {
  test('the app starts on the settings', async ({ page }) => {
    await seed(page, { pin: [OPENING] });
    await page.goto('./');
    await expect(h1(page)).toHaveText('Two talks, one slot. You pick.');
  });
});

test.describe('early on day 1', () => {
  test.use({ now: '2026-12-27T00:30:00+01:00' });

  test('the next talk shows, however far away', async ({ page }) => {
    await seed(page, { pin: [PUNK], set: { dayMax: { 1: 1 }, rooms: ['Späti x Komona'] } });
    await page.goto('./');
    await expect(rightNow(page).getByRole('button', { name: /^Next\s*Punk\s*in 16 h 30 min · 17:00/ })).toBeVisible();
  });
});

test.describe('staying in the same room', () => {
  const planned = { pin: [OPENING, BIKES], set: { dayMax: { 1: 2 } } };

  test('shows the talk in between, which can be added', async ({ page }) => {
    await seed(page, planned);
    await page.goto('./#/plan');
    const items = day(page, 1).getByRole('list').first().locator(':scope > li');
    await expect(items).toHaveCount(3);
    await expect(items.nth(1)).toContainText('Stay in access? Not in your plan');
    await expect(items.nth(1)).toContainText("They Can't Stop the Signal");
    await expect(day(page, 1).getByText('2 planned, at most 2')).toBeVisible();

    await items.nth(1).getByRole('button', { name: /^Add / }).click();
    await expect(day(page, 1).getByText('3 planned, at most 3')).toBeVisible();
    await expect(items).toHaveCount(3);
    await expect(day(page, 1).getByText(/^Stay in/)).toHaveCount(0);
  });

  test('also shows a talk that lost a duel, but not one marked "not for me"', async ({ page }) => {
    await seed(page, { ...planned, dec: [{ a: SIGNAL, b: OPENING, w: OPENING }] });
    await page.goto('./#/plan');
    const hint = day(page, 1).getByText('Stay in access? Not in your plan');
    await hint.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Not for me' }).click();
    await expect(hint).toHaveCount(0);
  });
});

test.describe('a friend’s plan', () => {
  test.use({ now: '2026-12-28T11:20:00+01:00' });
  const friend = (name: string, pin: string[]) => ({ id: name, name, added: '2026-12-27T20:00:00.000Z', state: { pin, set: { max: 1, dayMax: { 1: 0, 2: pin.length, 3: 0, 4: 0 } } } });

  test('opens from "Right now" and adds talks to your own', async ({ page }) => {
    await seed(page, { pin: [TELECOM], set: { dayMax: { 2: 1 } } }, [friend('Kim', [KINDLE]), friend('Robin', [SPYWARE, PHP])]);
    await page.goto('./#/plan');
    // soonest first: Robin is in a talk, Kim has one later
    const rows = rightNow(page).getByRole('button', { name: /See plan$/ });
    await expect(rows).toHaveText([/^Robin\s*Now.*ends in 20 min · access/s, /^Kim.*in 2 h 5 min · 13:25 · fork/s]);

    await rows.first().click();
    const plan = page.getByRole('dialog', { name: 'Robin’s plan' });
    await expect(plan.getByText('As of 27 Dec 2026, 21:00.')).toBeVisible();
    await expect(plan.getByRole('listitem')).toHaveCount(2);
    await expect(plan.getByRole('listitem').first()).toContainText('ends in 20 min · fits your plan');
    await expect(plan.getByRole('listitem').last()).toContainText('Next, in 1 h 30 min · fits your plan');

    // details open on top and lead back
    await plan.getByRole('button', { name: /Fixing php2shell.*access/s }).click();
    await page.getByRole('dialog', { name: 'Fixing php2shell' }).getByRole('button', { name: 'Back' }).click();
    await expect(plan).toBeVisible();

    await plan.getByRole('button', { name: 'Add Fixing php2shell' }).click();
    await expect(plan).toBeHidden();
    await expect(day(page, 2).getByText('2 planned, at most 2')).toBeVisible();
    await rows.first().click();
    await expect(plan.getByRole('listitem').last()).toContainText('in your plan');
  });

  test('opens from the friends list', async ({ page }) => {
    await seed(page, {}, [friend('Robin', [PHP])]);
    await page.goto('./');
    await page.getByRole('button', { name: /^Share/ }).click();
    await page.getByRole('button', { name: /^See plan\s*: Robin$/ }).click();
    await expect(page.getByRole('dialog', { name: 'Share & import' })).toBeHidden();
    const plan = page.getByRole('dialog', { name: 'Robin’s plan' });
    await expect(plan.getByText('Fixing php2shell')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(plan).toBeHidden();
  });
});
