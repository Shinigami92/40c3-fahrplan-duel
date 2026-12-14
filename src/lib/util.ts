const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const ms = (iso: string) => Date.parse(iso);
/** ISO strings carry Hamburg local time, so the clock time is just a slice. */
export const hm = (iso: string) => iso.slice(11, 16);
export function dateLabel(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MO[m - 1]}`;
}
export const lang2 = (l: string) => ({ English: 'EN', German: 'DE' })[l] ?? l;
export const pl = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : w.endsWith('sh') ? 'es' : 's'}`;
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
