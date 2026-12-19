import { pack, unpack } from './codec';
import type { Catalog, Decision, Friend, PlanState } from './types';
import { defaultSettings, isPid, pidKey, sanitizeFriend, sanitizeSettings, sanitizeState } from './store';
import { hash } from './util';

/**
 * Share codes: your decisions, hand-added talks and settings as one copyable string.
 * Current: "b" = binary (see codec.ts), "c" = the same, deflated when that is shorter; base64url.
 * Still read, from older links: "z"/"j" = JSON with hashed talk ids (deflated/plain), "p" = JSON plan snapshot.
 */
/** Errors carry a message key (see share.errors in src/i18n). */
export interface Shared {
  name: string;
  /** the sharer's device id; missing in codes from before it existed */
  pid?: string;
  state: PlanState;
  /** a "p" code: planned talks only, no decisions or preferences */
  snapshot?: boolean;
}

const short = (id: string) => hash(id).toString(36);

function unpackDec(tok: string, id: (s: string) => string | undefined): Decision | null {
  const [x, y, z] = tok.split('.');
  const a = id(x);
  if (!a) return null;
  if (y === 'k') return { back: a };
  if (y === 'o') return { out: a };
  if (y === 'd') return { out: a, drop: true };
  const b = id(y);
  if (!b) return null;
  if (z === 'm') return { maybe: [a, b] };
  return { a, b, w: z === '1' ? a : z === '2' ? b : null };
}

const b64url = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const res = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

export async function encodeShare(cat: Catalog, state: PlanState, name: string, pid: string) {
  const bytes = pack(cat, { name, pid: pidKey(pid) ?? '', state });
  if (typeof CompressionStream === 'function') {
    const z = await pipe(bytes, new CompressionStream('deflate-raw'));
    if (z.length < bytes.length) return `c${b64url(z)}`;
  }
  return `b${b64url(bytes)}`;
}

/** Planned talks only: for the QR code. */
export const encodePlan = (cat: Catalog, ids: string[], name: string, pid: string) => `b${b64url(pack(cat, { name, pid: pidKey(pid) ?? '', plan: ids }))}`;

/** Exactly these talks: pin them, cap each day at its count, and let every stage through. */
function planState(cat: Catalog, ids: string[]): PlanState {
  const pin = [...new Set(ids)];
  const dayMax = Object.fromEntries(cat.days.map((d) => [d.n, pin.filter((x) => cat.byId[x].day === d.n).length]));
  return { dec: [], pin, opt: [], set: { ...defaultSettings(), dayMax, rooms: [...cat.rooms] } };
}

/** The code itself, or anything containing it (a share link, text around it). */
export function extractCode(input: string) {
  const s = input.trim();
  const m = s.match(/import\/([bczjp][A-Za-z0-9_-]+)/) ?? s.match(/^([bczjp][A-Za-z0-9_-]{8,})$/);
  return m?.[1] ?? null;
}

export async function decodeShare(input: string, cat: Catalog): Promise<Shared> {
  const code = extractCode(input);
  if (!code) throw new Error('notCode');
  if (code[0] === 'b' || code[0] === 'c') {
    let p;
    try {
      const raw = unb64url(code.slice(1));
      p = unpack(cat, code[0] === 'c' ? await pipe(raw, new DecompressionStream('deflate-raw')) : raw);
    } catch (err) {
      throw new Error((err as Error).message === 'newer' ? 'newer' : 'damaged');
    }
    const pid = isPid(p.pid) ? p.pid : undefined;
    const name = p.name.slice(0, 40);
    if (p.plan) return { name, pid, snapshot: true, state: planState(cat, p.plan) };
    return { name, pid, state: sanitizeState(p.state) };
  }
  let o: { v?: number; n?: unknown; i?: unknown; d?: unknown; p?: unknown; o?: unknown; s?: unknown };
  try {
    const raw = unb64url(code.slice(1));
    const bytes = code[0] === 'z' ? await pipe(raw, new DecompressionStream('deflate-raw')) : raw;
    o = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('damaged');
  }
  if (o.v !== 1) throw new Error('newer');
  const ids = new Map([...Object.entries(cat.alias).map(([old, id]) => [short(old), id] as const), ...cat.events.map((e) => [short(e.id), e.id] as const)]);
  const id = (s: string) => ids.get(s);
  const name = typeof o.n === 'string' ? o.n.slice(0, 40) : '';
  const pid = isPid(o.i) ? o.i : undefined;
  if (code[0] === 'p') {
    const pin = typeof o.p === 'string' ? o.p.split('.').map(id).filter((x): x is string => !!x) : [];
    return { name, pid, snapshot: true, state: planState(cat, pin) };
  }
  const dec = typeof o.d === 'string' && o.d ? o.d.split(' ').map((t) => unpackDec(t, id)) : [];
  return {
    name,
    pid,
    state: {
      dec: dec.filter((d): d is Decision => !!d),
      pin: Array.isArray(o.p) ? o.p.map((x) => id(String(x))).filter((x): x is string => !!x) : [],
      opt: Array.isArray(o.o) ? o.o.map((x) => id(String(x))).filter((x): x is string => !!x) : [],
      set: sanitizeSettings(o.s),
    },
  };
}

export const shareLink = (code: string) => `${location.origin}${location.pathname}#/import/${code}`;

// ---------- backup files: everything, readable JSON ----------
export interface Backup {
  name: string;
  pid?: string;
  state: PlanState;
  friends: Friend[];
}

export const backupJson = (b: Backup) => JSON.stringify({ app: '40c3-fahrplan-duel', v: 1, exported: new Date().toISOString(), ...b }, null, 1);

export function readBackup(text: string): Backup {
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error('notBackup');
  }
  if (o.app !== '40c3-fahrplan-duel') throw new Error('notBackup');
  return {
    name: typeof o.name === 'string' ? o.name.slice(0, 40) : '',
    pid: isPid(o.pid) ? o.pid : undefined,
    state: sanitizeState(o.state),
    friends: Array.isArray(o.friends) ? o.friends.filter((f) => f && typeof f.name === 'string').map(sanitizeFriend) : [],
  };
}
