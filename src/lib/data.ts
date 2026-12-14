import { shallowRef } from 'vue';
import type { Catalog, Tag, Talk } from './types';
import { asset, dateLabel } from './util';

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
    const [data, tags] = await Promise.all([
      fetch(asset('data/schedule.json')).then((r) => {
        if (!r.ok) throw new Error(`schedule.json: HTTP ${r.status}`);
        return r.json() as Promise<{ events: Talk[]; fetched: string }>;
      }),
      fetch(asset('data/tags.json'))
        .then((r) => (r.ok ? r.json() : { talks: {} }))
        .catch(() => ({ talks: {} })) as Promise<{ talks: Record<string, Tag> }>,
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
        .map((n) => ({ n, label: dateLabel(first[n]) })),
      langs: [...new Set(events.map((e) => e.language))].sort(),
      rooms: [...mainRooms, ...new Set(events.filter((e) => e.hubOnly).map((e) => e.room))],
      mainRooms,
      fetched: data.fetched,
    };
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : String(err);
  }
}
