import { STYLE_KEYS, TOPIC_KEYS } from './engine';
import type { Catalog, Decision, PlanState, Settings } from './types';

/**
 * Compact binary share format. Talks are referred to by their stable number (Talk.n, kept in
 * public/data/ids.json, which only ever grows), written with just enough bits for the largest one.
 *
 *   4 bits format version · 1 bit kind (0 everything, 1 planned talks only) · 4 bits talk-number width − 1
 *   name, device id (length-prefixed UTF-8)
 *   kind 1: 8-bit count, talk numbers
 *   kind 0: 12-bit count, decisions (3-bit type, then 1 or 2 talk numbers);
 *           added talks and on-the-fly talks (8-bit count each); settings
 */
const VERSION = 1;
const PREFS = [...TOPIC_KEYS, ...STYLE_KEYS];
const T = { WinA: 0, WinB: 1, Neither: 2, Maybe: 3, Out: 4, Drop: 5, Back: 6 } as const;

class Writer {
  private out: number[] = [];
  private acc = 0;
  private n = 0;
  bits(v: number, w: number) {
    for (let i = w - 1; i >= 0; i--) {
      this.acc = (this.acc << 1) | ((v >>> i) & 1);
      if (++this.n === 8) {
        this.out.push(this.acc);
        this.acc = this.n = 0;
      }
    }
  }
  str(s: string) {
    const b = new TextEncoder().encode(s).slice(0, 255);
    this.bits(b.length, 8);
    for (const x of b) this.bits(x, 8);
  }
  done() {
    if (this.n) this.out.push(this.acc << (8 - this.n));
    return Uint8Array.from(this.out);
  }
}

class Reader {
  private i = 0;
  constructor(private b: Uint8Array) {}
  bits(w: number) {
    let v = 0;
    for (let k = 0; k < w; k++, this.i++) {
      const byte = this.b[this.i >> 3];
      if (byte === undefined) throw new Error('damaged');
      v = (v << 1) | ((byte >> (7 - (this.i & 7))) & 1);
    }
    return v >>> 0;
  }
  str() {
    const a = new Uint8Array(this.bits(8));
    for (let k = 0; k < a.length; k++) a[k] = this.bits(8);
    return new TextDecoder().decode(a);
  }
}

export interface Packed {
  name: string;
  pid: string;
  /** full state, or only the planned talk ids */
  state?: PlanState;
  plan?: string[];
}

export function pack(cat: Catalog, p: Packed) {
  const num = (id: string) => cat.byId[id]?.n;
  const W = Math.max(1, Math.ceil(Math.log2(Math.max(...cat.events.map((e) => e.n)) + 1)));
  const w = new Writer();
  const ref = (id: string) => w.bits(num(id)!, W);
  const known = (...ids: string[]) => ids.every((id) => num(id) !== undefined);
  const list = (ids: string[], countBits: number) => {
    const ok = ids.filter((id) => known(id)).slice(0, (1 << countBits) - 1);
    w.bits(ok.length, countBits);
    ok.forEach(ref);
  };
  w.bits(VERSION, 4);
  w.bits(p.state ? 0 : 1, 1);
  w.bits(W - 1, 4);
  w.str(p.name);
  w.str(p.pid);
  if (!p.state) {
    list(p.plan ?? [], 8);
    return w.done();
  }
  const s = p.state;
  const dec = s.dec.filter((d) => known(...('maybe' in d ? d.maybe : 'back' in d ? [d.back] : 'out' in d ? [d.out] : [d.a, d.b]))).slice(0, 4095);
  w.bits(dec.length, 12);
  for (const d of dec) {
    if ('maybe' in d) w.bits(T.Maybe, 3), ref(d.maybe[0]), ref(d.maybe[1]);
    else if ('back' in d) w.bits(T.Back, 3), ref(d.back);
    else if ('out' in d) w.bits(d.drop ? T.Drop : T.Out, 3), ref(d.out);
    else w.bits(d.w === null ? T.Neither : d.w === d.a ? T.WinA : T.WinB, 3), ref(d.a), ref(d.b);
  }
  list(s.pin, 8);
  list(s.opt, 8);
  const set = s.set;
  w.bits(set.max, 4);
  w.bits(set.buf, 6);
  w.bits(set.min, 7);
  const dm = Object.entries(set.dayMax).slice(0, 15);
  w.bits(dm.length, 4);
  for (const [day, v] of dm) w.bits(+day, 4), w.bits(v, 4);
  const strs = (v: string[] | null, countBits: number) => {
    w.bits(v ? 1 : 0, 1);
    if (!v) return;
    const l = v.slice(0, (1 << countBits) - 1);
    w.bits(l.length, countBits);
    l.forEach((x) => w.str(x));
  };
  strs(set.langs, 4);
  w.bits(set.days ? 1 : 0, 1);
  if (set.days) {
    w.bits(Math.min(set.days.length, 15), 4);
    set.days.slice(0, 15).forEach((d) => w.bits(d, 4));
  }
  strs(set.rooms, 6);
  for (const k of PREFS) w.bits((set.p[k] ?? 0) + 2, 3);
  return w.done();
}

/** Throws "damaged" or "newer" (message keys). Talks this app doesn't know are left out. */
export function unpack(cat: Catalog, bytes: Uint8Array): Packed {
  const byN = new Map([...cat.aliasN, ...cat.events.map((e) => [e.n, e.id] as const)]);
  const r = new Reader(bytes);
  if (r.bits(4) !== VERSION) throw new Error('newer');
  const planOnly = r.bits(1) === 1;
  const W = r.bits(4) + 1;
  const name = r.str();
  const pid = r.str();
  const ref = () => byN.get(r.bits(W));
  const list = (countBits: number) => {
    const out: string[] = [];
    for (let k = r.bits(countBits); k > 0; k--) {
      const id = ref();
      if (id) out.push(id);
    }
    return out;
  };
  if (planOnly) return { name, pid, plan: list(8) };
  const dec: Decision[] = [];
  for (let k = r.bits(12); k > 0; k--) {
    const t = r.bits(3);
    const a = ref();
    if (t === T.Back) a && dec.push({ back: a });
    else if (t === T.Out || t === T.Drop) a && dec.push(t === T.Drop ? { out: a, drop: true } : { out: a });
    else if (t <= T.Maybe) {
      const b = ref();
      if (!a || !b) continue;
      if (t === T.Maybe) dec.push({ maybe: [a, b] });
      else dec.push({ a, b, w: t === T.WinA ? a : t === T.WinB ? b : null });
    } else throw new Error('damaged');
  }
  const pin = list(8);
  const opt = list(8);
  const set: Settings = { max: r.bits(4), buf: r.bits(6), min: r.bits(7), dayMax: {}, langs: null, days: null, rooms: null, p: {} };
  for (let k = r.bits(4); k > 0; k--) set.dayMax[r.bits(4)] = r.bits(4);
  const strs = (countBits: number) => {
    if (!r.bits(1)) return null;
    const l: string[] = [];
    for (let k = r.bits(countBits); k > 0; k--) l.push(r.str());
    return l;
  };
  set.langs = strs(4);
  if (r.bits(1)) {
    set.days = [];
    for (let k = r.bits(4); k > 0; k--) set.days.push(r.bits(4));
  }
  set.rooms = strs(6);
  for (const k of PREFS) {
    const v = r.bits(3) - 2;
    if (v) set.p[k] = v;
  }
  return { name, pid, state: { dec, pin, opt, set } };
}
