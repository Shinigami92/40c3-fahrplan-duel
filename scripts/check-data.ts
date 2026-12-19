/**
 * Sanity checks for public/data before it is committed (refresh workflow) or deployed (deploy workflow).
 * The scraper parses HTML that changes without notice; this catches the ways that has gone wrong before
 * (empty schedule, ids that no longer match tags.json, page text leaking into bios) and the likely next ones.
 *
 * Usage: node scripts/check-data.ts [data dir, default public/data]
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Tag, Talk } from '../src/lib/types.ts';

const DATA = process.argv[2] ? resolve(process.argv[2]) : join(import.meta.dirname, '..', 'public', 'data');
/** avatar paths in schedule.json are relative to the served root */
const PUBLIC = dirname(DATA);

// Thresholds: generous enough for a few talks without abstract or speakers, strict enough to catch a parser that lost a field.
const MIN_EVENTS = 150;
const MIN_PER_DAY = 5;
const DAYS = [1, 2, 3, 4];
const CONGRESS = { from: '2026-12-26', to: '2026-12-31' };
const COVERAGE = { abstract: 0.9, language: 0.95, speakers: 0.85, recorded: 0.8, tags: 0.8 };
const TOPICS = new Set(['ai', 'sec', 'priv', 'pol', 'hw', 'code', 'sci', 'art', 'fun', 'comm']);

const errors: string[] = [];
const fail = (msg: string) => errors.push(msg);

function readJson<T>(name: string): T | undefined {
  try {
    return JSON.parse(readFileSync(join(DATA, name), 'utf8')) as T;
  } catch (err) {
    fail(`${name}: ${err instanceof Error ? err.message : err}`);
    return undefined;
  }
}

const schedule = readJson<{ conference?: unknown; fetched?: unknown; events?: unknown }>('schedule.json');
const ids = readJson<unknown>('ids.json');
const tags = readJson<{ talks?: Record<string, Tag> }>('tags.json');
const aliases = readJson<{ ids?: Record<string, unknown> }>('aliases.json');

const events: Talk[] = Array.isArray(schedule?.events) ? (schedule.events as Talk[]) : [];
if (schedule) {
  if (typeof schedule.conference !== 'string') fail('schedule.json: missing "conference"');
  if (typeof schedule.fetched !== 'string' || Number.isNaN(Date.parse(schedule.fetched))) fail('schedule.json: "fetched" is not a date');
  if (!Array.isArray(schedule.events)) fail('schedule.json: "events" is not a list');
}
if (events.length < MIN_EVENTS) fail(`only ${events.length} events, expected at least ${MIN_EVENTS}`);

// Markup and entities the scraper's text() should have removed, and page text that is not part of a field.
const LEFTOVER = [/<\/?(?:p|div|span|a|li|ul|ol|br|h[1-6]|img|section|picture|source|bdi|i|b)\b[^>]*>/i, /&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[0-9a-f]+);/i, /Other events with this speaker/i];
const leftover = (where: string, value: unknown) => {
  if (typeof value !== 'string') return;
  const hit = LEFTOVER.find((re) => re.test(value));
  if (hit) fail(`${where}: contains page residue matching ${hit} in ${JSON.stringify(value.slice(0, 80))}…`);
};

const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/;
const seenId = new Set<string>();
const seenN = new Set<number>();
for (const [i, e] of events.entries()) {
  const at = `event ${typeof e?.id === 'string' ? e.id : `#${i}`}`;
  if (!e || typeof e !== 'object') {
    fail(`${at}: not an object`);
    continue;
  }
  if (typeof e.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(e.id)) fail(`${at}: bad id`);
  else if (seenId.has(e.id)) fail(`${at}: duplicate id`);
  else seenId.add(e.id);
  if (!Number.isInteger(e.n) || e.n < 0) fail(`${at}: bad n ${e.n}`);
  else if (seenN.has(e.n)) fail(`${at}: duplicate n ${e.n}`);
  else seenN.add(e.n);
  if (typeof e.url !== 'string' || !/^https:\/\/(?:fahrplan\.)?events\.ccc\.de\//.test(e.url)) fail(`${at}: bad url ${e.url}`);
  for (const k of ['title', 'track', 'trackId', 'room'] as const) if (typeof e[k] !== 'string' || !e[k].trim()) fail(`${at}: empty ${k}`);
  for (const k of ['speakers', 'language', 'abstract', 'description'] as const) if (typeof e[k] !== 'string') fail(`${at}: ${k} is not a string`);
  for (const k of ['title', 'speakers', 'track', 'room', 'abstract', 'description'] as const) leftover(`${at} ${k}`, e[k]);
  if (typeof e.color !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(e.color)) fail(`${at}: bad color ${e.color}`);
  if (!DAYS.includes(e.day)) fail(`${at}: day ${e.day} is not one of ${DAYS.join(', ')}`);
  if (typeof e.start !== 'string' || !ISO.test(e.start) || typeof e.end !== 'string' || !ISO.test(e.end)) fail(`${at}: start/end are not ISO times with offset`);
  else {
    const minutes = (Date.parse(e.end) - Date.parse(e.start)) / 60_000;
    if (!(minutes > 0)) fail(`${at}: ends before it starts`);
    if (e.duration !== minutes) fail(`${at}: duration ${e.duration} ≠ ${minutes} min between start and end`);
    if (e.start.slice(0, 10) < CONGRESS.from || e.end.slice(0, 10) > CONGRESS.to) fail(`${at}: ${e.start} is outside the congress`);
  }
  if (!(e.recorded === true || e.recorded === false || e.recorded === null || e.recorded === undefined)) fail(`${at}: recorded is ${e.recorded}`);
  if (!(e.hubOnly === true || e.hubOnly === undefined)) fail(`${at}: hubOnly is ${e.hubOnly}`);
  if (!Array.isArray(e.people)) fail(`${at}: people is not a list`);
  else
    for (const p of e.people) {
      if (!p || typeof p.name !== 'string' || !p.name.trim()) fail(`${at}: speaker without name`);
      if (p?.bio !== undefined && typeof p.bio !== 'string') fail(`${at}: bio of ${p.name} is not a string`);
      leftover(`${at} speaker ${p?.name}`, p?.name);
      leftover(`${at} bio of ${p?.name}`, p?.bio);
      if (p?.avatar != null && (typeof p.avatar !== 'string' || !/^data\/avatars\/[\w-]+\.jpg$/.test(p.avatar) || !existsSync(join(PUBLIC, p.avatar))))
        fail(`${at}: avatar ${p.avatar} of ${p.name} is missing`);
    }
}

for (const d of DAYS) {
  const n = events.filter((e) => e?.day === d).length;
  if (n < MIN_PER_DAY) fail(`day ${d} has ${n} events, expected at least ${MIN_PER_DAY}`);
}

// Share codes refer to talks by n, an index into the append-only ids.json.
if (ids !== undefined) {
  if (!Array.isArray(ids) || !ids.every((x) => typeof x === 'string')) fail('ids.json: not a list of strings');
  else {
    if (new Set(ids).size !== ids.length) fail('ids.json: contains duplicates');
    for (const e of events) if (Number.isInteger(e?.n) && ids[e.n] !== e.id) fail(`event ${e.id}: ids.json[${e.n}] is ${JSON.stringify(ids[e.n])}`);
  }
}

// Old id -> current id, so decisions and codes from before an id changed keep working.
if (aliases !== undefined) {
  const map = aliases.ids;
  if (!map || typeof map !== 'object') fail('aliases.json: missing "ids"');
  else
    for (const [old, to] of Object.entries(map)) {
      if (typeof to !== 'string') fail(`aliases.json ${old}: target is not a string`);
      else if (seenId.has(old)) fail(`aliases.json ${old}: is a current talk id, so its decisions would move to ${to}`);
      else if (to in map) fail(`aliases.json ${old}: leads to ${to}, which is itself renamed; point it at the final id`);
      else if (Array.isArray(ids) && !ids.includes(to)) fail(`aliases.json ${old}: target ${to} is not in ids.json`);
      if (Array.isArray(ids) && !ids.includes(old)) fail(`aliases.json ${old}: not in ids.json, so old share codes can't refer to it`);
    }
}

if (tags !== undefined) {
  const talks = tags.talks;
  if (!talks || typeof talks !== 'object') fail('tags.json: missing "talks"');
  else
    for (const [id, t] of Object.entries(talks)) {
      if (!Array.isArray(t.topics) || !t.topics.length || !t.topics.every((x) => TOPICS.has(x))) fail(`tags.json ${id}: bad topics ${JSON.stringify(t.topics)}`);
      if (!(t.ai === null || (Number.isInteger(t.ai) && t.ai >= -2 && t.ai <= 2))) fail(`tags.json ${id}: bad ai ${t.ai}`);
      if (![1, 2, 3].includes(t.level)) fail(`tags.json ${id}: bad level ${t.level}`);
    }
}

// Coverage: a parser that silently loses a field leaves the count alone but empties the field everywhere.
const fahrplan = events.filter((e) => e && !e.hubOnly);
const share = (list: Talk[], ok: (e: Talk) => boolean) => (list.length ? list.filter(ok).length / list.length : 0);
const coverage: [string, number, number][] = [
  ['abstract', share(fahrplan, (e) => !!e.abstract?.trim()), COVERAGE.abstract],
  ['language', share(fahrplan, (e) => !!e.language?.trim()), COVERAGE.language],
  ['speakers', share(fahrplan, (e) => !!e.people?.length), COVERAGE.speakers],
  ['recording status', share(events, (e) => e.recorded != null), COVERAGE.recorded],
  ['hand-made tags (tags.json)', share(events, (e) => !!tags?.talks?.[e.id]), COVERAGE.tags],
];
for (const [what, got, min] of coverage)
  if (got < min) fail(`only ${Math.round(got * 100)}% of events have ${what}, expected at least ${Math.round(min * 100)}%`);

if (errors.length) {
  const shown = errors.slice(0, 50);
  console.error(`${DATA} failed ${errors.length} check(s):\n${shown.map((e) => `  - ${e}`).join('\n')}${errors.length > shown.length ? `\n  … and ${errors.length - shown.length} more` : ''}`);
  process.exit(1);
}
console.log(
  `${DATA} ok: ${events.length} events (${events.length - fahrplan.length} hub-only), ` +
    coverage.map(([what, got]) => `${what} ${Math.round(got * 100)}%`).join(', '),
);
