import { reactive, ref, watch } from 'vue';
import type { Decision, Friend, PlanState, Settings } from './types';
import { uid } from './util';

const KEY = '40c3-duel-v2';

export const defaultSettings = (): Settings => ({ max: 4, dayMax: {}, buf: 0, min: 0, langs: null, days: null, rooms: null, p: {} });
export const defaultState = (): PlanState => ({ dec: [], pin: [], opt: [], set: defaultSettings() });

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 300;
/** ids that identify a person across shares */
export const isPid = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{4,64}$/.test(v);
/** Share codes carry the first 12 characters of a device id; compare ids by that. */
export const pidKey = (pid?: string) => pid?.slice(0, 12);
export const sanitizeFriend = (f: Friend): Friend => ({
  id: String(f.id ?? uid()),
  ...(isPid(f.pid) ? { pid: f.pid } : {}),
  name: f.name.slice(0, 40),
  added: String(f.added ?? ''),
  state: sanitizeState(f.state),
});
const num = (v: unknown, lo: number, hi: number, dflt: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : dflt);
const strList = (v: unknown) => (Array.isArray(v) ? v.filter(isStr) : null);

/** Imported data is untrusted: keep only well-formed values. */
export function sanitizeSettings(o: unknown): Settings {
  const s = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
  const d = defaultSettings();
  const p: Record<string, number> = {};
  if (s.p && typeof s.p === 'object')
    for (const [k, v] of Object.entries(s.p)) {
      const n = num(v, -2, 2, 0);
      if (n && /^[a-z]{1,10}$/.test(k)) p[k] = n;
    }
  const dayMax: Record<number, number> = {};
  if (s.dayMax && typeof s.dayMax === 'object')
    for (const [k, v] of Object.entries(s.dayMax)) if (/^\d{1,2}$/.test(k)) dayMax[+k] = num(v, 0, 12, d.max);
  const langs = strList(s.langs);
  const rooms = strList(s.rooms);
  const days = Array.isArray(s.days) ? s.days.filter((x): x is number => Number.isInteger(x)) : null;
  return {
    max: num(s.max, 1, 12, d.max),
    dayMax,
    buf: num(s.buf, 0, 60, d.buf),
    min: num(s.min, 0, 95, d.min),
    langs: langs?.length ? langs : null,
    days: days?.length ? days : null,
    rooms: rooms?.length ? rooms : null,
    p,
  };
}

function sanitizeDecision(d: unknown): Decision | null {
  if (!d || typeof d !== 'object') return null;
  const o = d as Record<string, unknown>;
  if (Array.isArray(o.maybe) && o.maybe.length === 2 && o.maybe.every(isStr)) return { maybe: [o.maybe[0], o.maybe[1]] };
  if (isStr(o.back)) return { back: o.back };
  if (isStr(o.out)) return o.drop ? { out: o.out, drop: true } : { out: o.out };
  if (isStr(o.a) && isStr(o.b) && (o.w === null || o.w === o.a || o.w === o.b)) return { a: o.a, b: o.b, w: o.w as string | null };
  return null;
}

export function sanitizeState(o: unknown): PlanState {
  const s = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
  return {
    dec: Array.isArray(s.dec) ? s.dec.map(sanitizeDecision).filter((d): d is Decision => !!d) : [],
    pin: strList(s.pin) ?? [],
    opt: strList(s.opt) ?? [],
    set: sanitizeSettings(s.set),
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const o = JSON.parse(raw);
      return {
        state: sanitizeState(o.state),
        name: typeof o.name === 'string' ? o.name.slice(0, 40) : '',
        id: isPid(o.id) ? o.id : uid(),
        friends: Array.isArray(o.friends)
          ? o.friends
              .filter((f: Friend) => f && isStr(f.id) && typeof f.name === 'string')
              .map(sanitizeFriend)
          : [],
      };
    }
  } catch {
    /* private mode or broken data: start fresh */
  }
  return { state: defaultState(), name: '', id: uid(), friends: [] as Friend[] };
}

const initial = load();
/** Your own decisions and settings. */
export const me = reactive<PlanState>(initial.state);
/** Shown to friends when you share. The id is random, made once per device, and lets friends recognise a newer code from you. */
export const profile = reactive({ name: initial.name, id: initial.id });
export const friends = ref<Friend[]>(initial.friends);

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ state: me, name: profile.name, id: profile.id, friends: friends.value }));
  } catch {
    /* storage full or disabled */
  }
}
watch([me, profile, friends], save, { deep: true });

/** The same state with talk ids that changed replaced by the current ones (see Catalog.alias). */
export function renameTalks(s: PlanState, alias: Record<string, string>): PlanState {
  const id = (x: string) => alias[x] ?? x;
  const ids = (l: string[]) => [...new Set(l.map(id))];
  const dec = s.dec.map((d): Decision => {
    if ('maybe' in d) return { maybe: [id(d.maybe[0]), id(d.maybe[1])] };
    if ('back' in d) return { back: id(d.back) };
    if ('out' in d) return { ...d, out: id(d.out) };
    return { a: id(d.a), b: id(d.b), w: d.w === null ? null : id(d.w) };
  });
  return { ...s, dec, pin: ids(s.pin), opt: ids(s.opt) };
}

export function replaceState(next: PlanState) {
  me.dec = next.dec;
  me.pin = next.pin;
  me.opt = next.opt;
  me.set = next.set;
}
export const snapshot = (): PlanState => JSON.parse(JSON.stringify(me));
