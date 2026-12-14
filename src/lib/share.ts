import type { Catalog, Decision, Friend, PlanState } from './types';
import { sanitizeSettings, sanitizeState } from './store';
import { hash, uid } from './util';

/**
 * Share codes: your decisions, hand-added talks and settings as one copyable string.
 * Talk ids are shortened to a base36 hash of the slug, decisions to short tokens,
 * then the JSON is deflated and base64url-encoded. "z" = deflated, "j" = plain (no CompressionStream).
 */
export interface Shared {
  name: string;
  state: PlanState;
}

const short = (id: string) => hash(id).toString(36);

function packDec(d: Decision) {
  if ('maybe' in d) return `${short(d.maybe[0])}.${short(d.maybe[1])}.m`;
  if ('back' in d) return `${short(d.back)}.k`;
  if ('out' in d) return `${short(d.out)}.${d.drop ? 'd' : 'o'}`;
  return `${short(d.a)}.${short(d.b)}.${d.w === null ? 0 : d.w === d.a ? 1 : 2}`;
}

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

export async function encodeShare(state: PlanState, name: string) {
  const json = JSON.stringify({ v: 1, n: name || undefined, d: state.dec.map(packDec).join(' '), p: state.pin.map(short), s: state.set });
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream === 'function') return `z${b64url(await pipe(bytes, new CompressionStream('deflate-raw')))}`;
  return `j${b64url(bytes)}`;
}

/** The code itself, or anything containing it (a share link, text around it). */
export function extractCode(input: string) {
  const s = input.trim();
  const m = s.match(/import\/([zj][A-Za-z0-9_-]+)/) ?? s.match(/^([zj][A-Za-z0-9_-]{8,})$/);
  return m?.[1] ?? null;
}

export async function decodeShare(input: string, cat: Catalog): Promise<Shared> {
  const code = extractCode(input);
  if (!code) throw new Error('That doesn’t look like a share code or link.');
  let o: { v?: number; n?: unknown; d?: unknown; p?: unknown; s?: unknown };
  try {
    const raw = unb64url(code.slice(1));
    const bytes = code[0] === 'z' ? await pipe(raw, new DecompressionStream('deflate-raw')) : raw;
    o = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('The code is incomplete or damaged. Copy it again in full.');
  }
  if (o.v !== 1) throw new Error('This code comes from a newer version of the app. Reload to update.');
  const ids = new Map(cat.events.map((e) => [short(e.id), e.id]));
  const id = (s: string) => ids.get(s);
  const dec = typeof o.d === 'string' && o.d ? o.d.split(' ').map((t) => unpackDec(t, id)) : [];
  return {
    name: typeof o.n === 'string' ? o.n.slice(0, 40) : '',
    state: {
      dec: dec.filter((d): d is Decision => !!d),
      pin: Array.isArray(o.p) ? o.p.map((x) => id(String(x))).filter((x): x is string => !!x) : [],
      set: sanitizeSettings(o.s),
    },
  };
}

export const shareLink = (code: string) => `${location.origin}${location.pathname}#/import/${code}`;

// ---------- backup files: everything, readable JSON ----------
export interface Backup {
  name: string;
  state: PlanState;
  friends: Friend[];
}

export const backupJson = (b: Backup) => JSON.stringify({ app: '40c3-fahrplan-duel', v: 1, exported: new Date().toISOString(), ...b }, null, 1);

export function readBackup(text: string): Backup {
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error('This file isn’t a backup from this app.');
  }
  if (o.app !== '40c3-fahrplan-duel') throw new Error('This file isn’t a backup from this app.');
  return {
    name: typeof o.name === 'string' ? o.name.slice(0, 40) : '',
    state: sanitizeState(o.state),
    friends: Array.isArray(o.friends)
      ? o.friends
          .filter((f) => f && typeof f.name === 'string')
          .map((f) => ({ id: String(f.id ?? uid()), name: f.name.slice(0, 40), added: String(f.added ?? ''), state: sanitizeState(f.state) }))
      : [],
  };
}
