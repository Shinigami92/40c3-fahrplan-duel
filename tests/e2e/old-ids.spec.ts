import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures.ts';

/**
 * In Dec 2026 the Fahrplan put a number in front of every talk slug. Saved decisions, share codes and backups
 * from before still use the old ids (and old talk numbers); public/data/aliases.json leads them to the current talks.
 */
const json = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const { events } = json('../fixtures/schedule.json') as { events: { id: string; day: number }[] };
const aliases = (json('../../public/data/aliases.json') as { ids: Record<string, string> }).ids;
const ids = json('../../public/data/ids.json') as string[];
const oldIdOf = Object.fromEntries(Object.entries(aliases).map(([old, id]) => [id, old]));

// two renamed talks on different days, so a plan can hold both
const first = events.find((e) => oldIdOf[e.id])!;
const second = events.find((e) => oldIdOf[e.id] && e.day !== first.day)!;
const [oldA, oldB] = [oldIdOf[first.id], oldIdOf[second.id]];

const decisionsSoFar = (page: import('@playwright/test').Page) => page.locator('span', { has: page.locator('b'), hasText: 'decisions so far' });

test('decisions saved with old ids are kept', async ({ page }) => {
  await page.addInitScript(
    ([a, b]) => {
      if (localStorage.getItem('40c3-duel-v2')) return; // only before the first load
      const set = { max: 4, dayMax: {}, buf: 0, min: 0, langs: null, days: null, rooms: null, p: {} };
      localStorage.setItem('40c3-duel-v2', JSON.stringify({ state: { dec: [{ a, b, w: a }, { out: b }], pin: [a], opt: [], set }, name: '', id: 'device-1234', friends: [] }));
    },
    [oldA, oldB],
  );
  await page.goto('./');
  await expect(decisionsSoFar(page)).toHaveText('2 decisions so far');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('40c3-duel-v2')!).state);
  expect(saved.dec).toEqual([{ a: first.id, b: second.id, w: first.id }, { out: second.id }]);
  expect(saved.pin).toEqual([first.id]);
});

test('share codes with old talk numbers still import', async ({ page }) => {
  // a "planned talks only" code (as in the QR code) in the binary format, by hand: see src/lib/codec.ts
  const bits: number[] = [];
  const put = (v: number, w: number) => {
    for (let i = w - 1; i >= 0; i--) bits.push((v >>> i) & 1);
  };
  const W = 9; // enough for every number in ids.json
  const str = (s: string) => (put(s.length, 8), [...s].forEach((c) => put(c.charCodeAt(0), 8)));
  put(1, 4); // format version
  put(1, 1); // planned talks only
  put(W - 1, 4);
  str('Kim');
  str('');
  put(2, 8);
  for (const old of [oldA, oldB]) put(ids.indexOf(old), W);
  const bytes = Buffer.alloc(Math.ceil(bits.length / 8));
  bits.forEach((b, i) => (bytes[i >> 3] |= b << (7 - (i & 7))));
  expect(ids.indexOf(oldA)).toBeLessThan(ids.indexOf(first.id));

  await page.goto(`./#/import/b${bytes.toString('base64url')}`);
  const dialog = page.getByRole('dialog', { name: 'Share & import' });
  await expect(dialog.getByText('Kim’s plan')).toBeVisible();
  await expect(dialog.getByText('2 talks planned (from a QR code: the plan only)')).toBeVisible();
});

test('backups with old ids restore', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Share/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Share & import' });
  const set = { max: 4, dayMax: {}, buf: 0, min: 0, langs: null, days: null, rooms: null, p: {} };
  const backup = {
    app: '40c3-fahrplan-duel',
    v: 1,
    name: 'Sam',
    state: { dec: [{ a: oldA, b: oldB, w: null }], pin: [], opt: [oldB], set },
    friends: [{ id: 'f1', name: 'Alex', added: '', state: { dec: [{ out: oldA }], pin: [oldB], opt: [], set } }],
  };
  await dialog.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await dialog.getByRole('button', { name: 'Restore', exact: true }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(decisionsSoFar(page)).toHaveText('1 decisions so far');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('40c3-duel-v2')!));
  expect(saved.state.dec).toEqual([{ a: first.id, b: second.id, w: null }]);
  expect(saved.state.opt).toEqual([second.id]);
  expect(saved.friends[0].state.dec).toEqual([{ out: first.id }]);
  expect(saved.friends[0].state.pin).toEqual([second.id]);
});
