import { shallowRef } from 'vue';
import type { Catalog, Tag, Talk } from './types';
import { asset } from './util';

const TRACK_TOPIC: Record<string, string> = {
  'security-hacking': 'sec',
  hardware: 'hw',
  science: 'sci',
  'art-culture-beauty': 'art',
  entertainment: 'fun',
  'chaos-community-creations': 'comm',
  'ethics-society-politics': 'pol',
};

export const catalog = shallowRef<Catalog | null>(null);
export const loadError = shallowRef('');

export async function loadCatalog() {
  try {
    const optional = <T>(name: string, fallback: T) =>
      fetch(asset(`data/${name}`))
        .then((r) => (r.ok ? (r.json() as Promise<T>) : fallback))
        .catch(() => fallback);
    const [data, tags, aliases, ids] = await Promise.all([
      fetch(asset('data/schedule.json')).then((r) => {
        if (!r.ok) throw new Error(`schedule.json: HTTP ${r.status}`);
        return r.json() as Promise<{ events: Talk[]; fetched: string }>;
      }),
      optional<{ talks: Record<string, Tag> }>('tags.json', { talks: {} }),
      optional<{ ids: Record<string, string> }>('aliases.json', { ids: {} }),
      optional<string[]>('ids.json', []),
    ]);
    const events = data.events.map((e) => ({
      ...e,
      people: e.people?.map((p) => ({ ...p, avatar: p.avatar ? asset(p.avatar) : null })),
    }));
    const tag: Record<string, Tag> = {};
    for (const e of events) {
      // talks added after tagging fall back to their track
      const t = tags.talks[e.id];
      tag[e.id] = t ? { topics: t.topics, ai: t.ai, level: t.level } : { topics: [TRACK_TOPIC[e.trackId] ?? (e.hubOnly ? 'fun' : 'comm')], ai: null, level: 2 };
    }
    const first: Record<number, string> = {};
    for (const e of events) if (!first[e.day] || e.start < first[e.day]) first[e.day] = e.start;
    const mainRooms = [...new Set(events.filter((e) => !e.hubOnly).map((e) => e.room))].sort();
    catalog.value = {
      events,
      byId: Object.fromEntries(events.map((e) => [e.id, e])),
      tag,
      days: Object.keys(first)
        .map(Number)
        .sort((a, b) => a - b)
        .map((n) => ({ n, date: first[n] })),
      langs: [...new Set(events.map((e) => e.language))].sort(),
      rooms: [...mainRooms, ...new Set(events.filter((e) => e.hubOnly).map((e) => e.room))],
      mainRooms,
      fetched: data.fetched,
      alias: aliases.ids,
      // ids.json maps every number ever handed out to its id; numbers of renamed talks lead to the current id
      aliasN: new Map(ids.flatMap((id, n) => (aliases.ids[id] ? [[n, aliases.ids[id]] as const] : []))),
    };
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  }
}
