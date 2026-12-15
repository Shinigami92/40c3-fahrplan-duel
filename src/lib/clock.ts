import { computed, ref } from 'vue';
import type { Talk } from './types';
import { ms } from './util';

/**
 * The current time, ticking every 30 s. For trying it out before the congress, add ?now=2026-12-28T14:10
 * to the URL (before the #): the clock then starts there and keeps running.
 */
const fake = Date.parse(new URLSearchParams(location.search).get('now') ?? '');
const offset = Number.isNaN(fake) ? 0 : fake - Date.now();
export const now = ref(Date.now() + offset);
const tick = () => (now.value = Date.now() + offset);
setInterval(tick, 30_000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && tick());

/** Whole minutes, for things that should not recompute every tick. */
export const minute = computed(() => Math.floor(now.value / 60_000) * 60_000);

export type Phase = 'past' | 'live' | 'future';
export const phase = (e: Talk, t = now.value): Phase => (ms(e.end) <= t ? 'past' : ms(e.start) <= t ? 'live' : 'future');
/** Whole minutes from now until an ISO time, at least 1. */
export const minsUntil = (iso: string) => Math.max(1, Math.round((ms(iso) - now.value) / 60_000));
/** How far a talk has run, 0–100. */
export const progress = (e: Talk) => Math.min(100, Math.max(0, ((now.value - ms(e.start)) / (ms(e.end) - ms(e.start))) * 100));
