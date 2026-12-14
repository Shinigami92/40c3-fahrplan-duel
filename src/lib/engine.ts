import type { Catalog, PlanState, Talk } from './types';
import { hm, ms, pairKey } from './util';

export const TOPICS: [string, string][] = [
  ['ai', 'AI & machine learning'],
  ['sec', 'Security & exploits'],
  ['priv', 'Privacy & surveillance'],
  ['pol', 'Politics & society'],
  ['hw', 'Hardware & making'],
  ['code', 'Software & code'],
  ['sci', 'Science & medicine'],
  ['art', 'Art & culture'],
  ['fun', 'Shows & games'],
  ['comm', 'Community & CCC'],
];
const TOPIC = Object.fromEntries(TOPICS);
export const LEVEL = ['Skip', 'Less', 'Neutral', 'More', 'Love it'];
export const STYLE = [
  { k: 'tone', label: 'AI talks', ends: ['Critical', 'No preference', 'Optimistic'], words: ['Strongly critical', 'Critical', 'No preference', 'Optimistic', 'Strongly optimistic'] },
  { k: 'lang', label: 'Language', ends: ['German', 'Either', 'English'], words: ['German, please', 'Rather German', 'Either', 'Rather English', 'English, please'] },
  { k: 'depth', label: 'Depth', ends: ['Accessible', 'Mixed', 'Deep technical'], words: ['Accessible only', 'Rather accessible', 'Mixed', 'Rather technical', 'Deep technical'] },
  { k: 'live', label: 'Recordings', ends: ['Recorded', 'Either', 'Live only'], words: ['Recorded only', 'Rather recorded', 'Either', 'Rather live-only', 'Live-only first'] },
];

// ---------- preferences → match score ----------
export type Factor = [number, string];

export function factors(cat: Catalog, e: Talk, p: Record<string, number>): Factor[] {
  const t = cat.tag[e.id];
  const f: Factor[] = [];
  t.topics.forEach((k, i) => {
    const v = (p[k] || 0) * (i ? 0.6 : 1);
    if (v) f.push([v, TOPIC[k]]);
  });
  if (t.ai && p.tone) f.push([p.tone * t.ai * 0.75, t.ai < 0 ? 'AI-critical' : 'AI-optimistic']);
  if (p.lang) f.push([p.lang * (e.language === 'English' ? 0.5 : -0.5), e.language]);
  if (p.depth && t.level !== 2) f.push([p.depth * (t.level - 2) * 0.5, t.level === 3 ? 'deep technical' : 'accessible']);
  if (p.live && e.recorded != null) f.push([p.live * (e.recorded ? -0.5 : 0.5), e.recorded ? 'recorded' : 'not recorded']);
  return f;
}

export function matchScores(cat: Catalog, p: Record<string, number>) {
  const m: Record<string, number> = {};
  for (const e of cat.events) m[e.id] = Math.round(100 / (1 + Math.exp(-factors(cat, e, p).reduce((s, [v]) => s + v, 0))));
  return m;
}

export function reasons(cat: Catalog, e: Talk, p: Record<string, number>) {
  return factors(cat, e, p)
    .sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))
    .slice(0, 3)
    .map(([v, n]) => `${v > 0 ? '+' : '−'} ${n}`);
}

// ---------- duel engine: replay decisions, find the next clash ----------
export type OutWhy = 'low' | 'drop' | 'no' | 'neither' | 'lost';
export interface Out {
  why: OutWhy;
  other?: string;
}
export interface DuelState {
  out: Map<string, Out>;
  wins: Record<string, number>;
  alive: Talk[];
  play: Talk[];
  next: [Talk, Talk] | null;
  /** estimated clashes left per day */
  left: Record<number, number>;
  /** only "maybe" pairs are left: time for final decisions */
  final: boolean;
  maybes: number;
  buf: number;
}

export const rooms = (cat: Catalog, s: PlanState) => s.set.rooms ?? cat.mainRooms;
export const inFilter = (cat: Catalog, s: PlanState, e: Talk) =>
  (!s.set.langs || s.set.langs.includes(e.language)) && (!s.set.days || s.set.days.includes(e.day)) && rooms(cat, s).includes(e.room);

export const overlap = (a: Talk, b: Talk, buf: number) => a.day === b.day && ms(a.start) < ms(b.end) + buf && ms(b.start) < ms(a.end) + buf;
export const overlapMin = (a: Talk, b: Talk) => Math.round((Math.min(ms(a.end), ms(b.end)) - Math.max(ms(a.start), ms(b.start))) / 60000);

/** size of the largest clash-free subset (greedy by end time) */
function mis(list: Talk[], buf: number) {
  let n = 0;
  let end = -Infinity;
  for (const e of [...list].sort((a, b) => ms(a.end) - ms(b.end)))
    if (ms(e.start) >= end) {
      n++;
      end = ms(e.end) + buf;
    }
  return n;
}

export function replay(cat: Catalog, match: Record<string, number>, s: PlanState): DuelState {
  const buf = s.set.buf * 60000;
  const out = new Map<string, Out>();
  const wins: Record<string, number> = {};
  const later = new Set<string>();
  const play = cat.events.filter((e) => inFilter(cat, s, e));
  for (const e of play) if (match[e.id] < s.set.min) out.set(e.id, { why: 'low' });
  for (const d of s.dec) {
    if ('maybe' in d) later.add(pairKey(...d.maybe));
    else if ('back' in d) out.delete(d.back);
    else if ('out' in d) out.set(d.out, { why: d.drop ? 'drop' : 'no' });
    else if (d.w === null) {
      out.set(d.a, { why: 'neither', other: d.b });
      out.set(d.b, { why: 'neither', other: d.a });
    } else {
      const l = d.w === d.a ? d.b : d.a;
      out.set(l, { why: 'lost', other: d.w });
      wins[d.w] = (wins[d.w] || 0) + 1;
    }
  }
  const alive = play.filter((e) => !out.has(e.id)).sort((a, b) => ms(a.start) - ms(b.start) || match[b.id] - match[a.id]);
  // Next clash: the earliest pair not marked "maybe". Once only maybes are left, they come back as final decisions.
  let next: [Talk, Talk] | null = null;
  let firstLater: [Talk, Talk] | null = null;
  let maybes = 0;
  for (let i = 0; i < alive.length; i++)
    for (let j = i + 1; j < alive.length; j++) {
      const T = alive[i];
      const U = alive[j];
      if (ms(U.start) >= ms(T.end) + buf) break;
      if (!overlap(T, U, buf)) continue;
      if (later.has(pairKey(T.id, U.id))) {
        maybes++;
        firstLater ??= [T, U];
      } else next ??= [T, U];
    }
  const final = !next && !!firstLater;
  if (final) next = firstLater;
  const left: Record<number, number> = {};
  for (const d of cat.days) {
    const a = alive.filter((e) => e.day === d.n);
    left[d.n] = a.length - mis(a, buf);
  }
  return { out, wins, alive, play, next, left, final, maybes, buf };
}

// ---------- planner ----------
export interface RestItem {
  e: Talk;
  /** planned talks it clashes with */
  clash: Talk[];
  why: string;
}
export interface DayPlan {
  pick: Talk[];
  rest: RestItem[];
  gone: { e: Talk; why: string }[];
  open: number;
  max: number;
}

export const dayMax = (s: PlanState, day: number) => s.set.dayMax[day] ?? s.set.max;

/**
 * Per day: every talk you added by hand, then the best clash-free talks still in the running
 * up to the day's limit (weighted interval scheduling with a cardinality cap).
 */
export function makePlan(cat: Catalog, match: Record<string, number>, s: PlanState, st: DuelState): Record<number, DayPlan> {
  const res: Record<number, DayPlan> = {};
  const w = (e: Talk) => 100 + match[e.id] + 25 * (st.wins[e.id] || 0);
  for (const day of cat.days) {
    const K = dayMax(s, day.n);
    const dayAlive = st.alive.filter((e) => e.day === day.n);
    const pinned = dayAlive.filter((e) => s.pin.includes(e.id));
    const items = dayAlive
      .filter((e) => !pinned.includes(e) && !pinned.some((p) => overlap(p, e, st.buf)))
      .sort((a, b) => ms(a.end) - ms(b.end) || ms(a.start) - ms(b.start));
    const cap = Math.max(0, K - pinned.length);
    const n = items.length;
    const prev = items.map((it) => items.filter((j) => ms(j.end) + st.buf <= ms(it.start)).length);
    const dp = Array.from({ length: n + 1 }, () => Array<number>(cap + 1).fill(0));
    for (let i = 1; i <= n; i++)
      for (let k = 0; k <= cap; k++) {
        dp[i][k] = dp[i - 1][k];
        if (k > 0) dp[i][k] = Math.max(dp[i][k], w(items[i - 1]) + dp[prev[i - 1]][k - 1]);
      }
    const pick = [...pinned];
    for (let i = n, k = cap; i > 0 && k > 0; ) {
      if (dp[i][k] !== dp[i - 1][k]) {
        pick.push(items[i - 1]);
        k--;
        i = prev[i - 1];
      } else i--;
    }
    pick.sort((a, b) => ms(a.start) - ms(b.start));
    const rest = dayAlive
      .filter((e) => !pick.includes(e))
      .sort((a, b) => ms(a.start) - ms(b.start))
      .map((e) => {
        const clash = pick.filter((x) => overlap(x, e, st.buf));
        const why = clash.length
          ? `Clashes with “${clash[0].title}” (${hm(clash[0].start)}–${hm(clash[0].end)})`
          : `Day limit of ${K}; the planned ones matched you better or won more duels`;
        return { e, clash, why };
      });
    const gone = st.play
      .filter((e) => e.day === day.n && st.out.has(e.id))
      .sort((a, b) => ms(a.start) - ms(b.start))
      .map((e) => {
        const o = st.out.get(e.id)!;
        const other = o.other ? cat.byId[o.other] : undefined;
        const why = {
          lost: `Lost to “${other?.title}”`,
          neither: `You passed on both this and “${other?.title}”`,
          no: 'You said not for me',
          drop: 'Removed from the plan',
          low: `Below your ${s.set.min}% match cut-off (${match[e.id]}%)`,
        }[o.why];
        return { e, why };
      });
    res[day.n] = { pick, rest, gone, open: st.left[day.n], max: K };
  }
  return res;
}
