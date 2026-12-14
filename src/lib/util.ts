export const ms = (iso: string) => Date.parse(iso);
/** ISO strings carry Hamburg local time, so the clock time is just a slice. */
export const hm = (iso: string) => iso.slice(11, 16);
export const lang2 = (l: string) => ({ English: 'EN', German: 'DE' })[l] ?? l;
/** BCP 47 tag of a talk's language, so screen readers pronounce titles and abstracts right */
export const langTag = (l: string) => ({ English: 'en', German: 'de' })[l];
export const sum = (o: Record<string | number, number>) => Object.values(o).reduce((a, b) => a + b, 0);
export const pairKey = (x: string, y: string) => (x < y ? `${x}|${y}` : `${y}|${x}`);

/** FNV-1a, 32 bit */
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export const initials = (n: string) =>
  n
    .split(/[\s/._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

export const paragraphs = (t: string) => t.split(/\n{2,}/).filter((p) => p.trim());
export const asset = (path: string) => import.meta.env.BASE_URL + path;
export const uid = () => (typeof globalThis.crypto?.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
