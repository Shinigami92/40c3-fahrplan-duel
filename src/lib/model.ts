import { computed, reactive, shallowRef } from 'vue';
import { m } from '../i18n';
import { minute, now } from './clock';
import { catalog } from './data';
import { makePlan, matchScores, overlap, reasons, replay } from './engine';
import { friends, me, snapshot } from './store';
import type { Catalog, Decision, PlanState, Talk } from './types';
import { ms } from './util';

/** Only used after the catalog has loaded (App renders nothing before). */
export const cat = computed(() => catalog.value as Catalog);

function planFor(s: PlanState) {
  const match = matchScores(cat.value, s.set.p);
  const st = replay(cat.value, match, s);
  return { match, st, plan: makePlan(cat.value, match, s, st) };
}

export const match = computed(() => matchScores(cat.value, me.set.p));
export const st = computed(() => replay(cat.value, match.value, me, minute.value));
export const plan = computed(() => makePlan(cat.value, match.value, me, st.value));
export const planned = computed(() => new Set(cat.value.days.flatMap((d) => plan.value[d.n].pick.map((e) => e.id))));
/** "On the fly" talks that are not in the plan right now, by start time. */
export const onTheFly = computed(() =>
  me.opt
    .map((id) => cat.value.byId[id])
    .filter((e): e is Talk => !!e && !planned.value.has(e.id))
    .sort((a, b) => a.start.localeCompare(b.start)),
);
export function toggleOpt(e: Talk) {
  const on = me.opt.includes(e.id);
  change(on ? m.value.toast.unkept(e.title) : m.value.toast.kept(e.title), () => {
    me.opt = on ? me.opt.filter((x) => x !== e.id) : [...me.opt, e.id];
  });
}
/** Reason keys of the strongest factors for a talk. */
export const whyKeys = (e: Talk) => reasons(cat.value, e, me.set.p);
export const reasonLabel = (key: string) =>
  key.startsWith('lang:') ? (m.value.langName[key.slice(5)] ?? key.slice(5)) : (m.value.topics[key] ?? m.value.factor[key] ?? key);
/** "+ AI & machine learning", "− German", … */
export const why = (e: Talk) => whyKeys(e).map(([v, k]) => `${v > 0 ? '+' : '−'} ${reasonLabel(k)}`);

/** For each friend: the talks in their plan, computed from their own decisions and preferences. */
export const friendPlans = computed(() =>
  friends.value.map((f) => {
    const { plan: p } = planFor(f.state);
    const talks = cat.value.days.flatMap((d) => p[d.n].pick);
    return { id: f.id, name: f.name, added: f.added, talks, ids: new Set(talks.map((e) => e.id)) };
  }),
);
/** Names of the friends who plan a talk; `except` leaves out one friend by id. */
export const goingFriends = (id: string, except?: string) => friendPlans.value.filter((f) => f.id !== except && f.ids.has(id)).map((f) => f.name);
export const planSize = (s: PlanState) => {
  const { plan: p } = planFor(s);
  return cat.value.days.reduce((n, d) => n + p[d.n].pick.length, 0);
};

// ---------- during the congress ----------
/** Days where every talk has ended (talks run past midnight, so a day can end after its date). */
export const dayOver = computed(() => Object.fromEntries(cat.value.days.map((d) => [d.n, cat.value.events.filter((e) => e.day === d.n).every((e) => ms(e.end) <= now.value)])));
/** From midnight before the first talk until the last one ends. */
export const during = computed(() => {
  const first = cat.value.days[0]?.date;
  return !!first && now.value >= ms(`${first.slice(0, 10)}T00:00:00${first.slice(19)}`) && cat.value.days.some((d) => !dayOver.value[d.n]);
});
/** The current congress day. */
export const today = computed(() => (during.value ? cat.value.days.find((d) => !dayOver.value[d.n])?.n : undefined));
/** Talks are planned for today, and by choice: the planner also fills the days of someone who never decided anything. */
export const hasPlanToday = computed(() => today.value !== undefined && plan.value[today.value].pick.length > 0 && me.dec.length + me.pin.length > 0);

// ---------- toast ----------
export const toastState = reactive({ msg: '', undo: null as null | (() => void), n: 0 });
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string, undo?: () => void) {
  toastState.msg = msg;
  toastState.undo = undo ?? null;
  toastState.n++;
  holdToast(false);
}
/** Keep the toast up while the pointer or keyboard focus is on it (WCAG 2.2.1). */
export function holdToast(hold: boolean) {
  clearTimeout(toastTimer);
  if (!hold) toastTimer = setTimeout(() => (toastState.msg = ''), toastState.undo ? 6000 : 3500);
}

/** Change your state; the toast's Undo restores exactly what was there before. */
export function change(msg: string, fn: () => void) {
  const before = snapshot();
  fn();
  toast(msg, () => {
    me.dec = before.dec;
    me.pin = before.pin;
    me.set = before.set;
  });
}
export const decide = (d: Decision, msg: string) => change(msg, () => me.dec.push(d));

// ---------- plan editing ----------
/**
 * Put a talk into the plan by hand: brings it back if it was out, replaces hand-added talks it clashes with,
 * and on a full day raises that day's limit by one.
 */
function pinInto(e: Talk) {
  if (st.value.out.has(e.id)) me.dec.push({ back: e.id });
  const p = plan.value[e.day];
  const clashes = p.pick.filter((x) => x.id !== e.id && overlap(x, e, st.value.buf));
  me.pin = me.pin.filter((x) => x !== e.id && !clashes.some((c) => c.id === x));
  me.pin.push(e.id);
  if (!clashes.length && !p.pick.some((x) => x.id === e.id) && p.pick.length >= p.max) me.set.dayMax = { ...me.set.dayMax, [e.day]: p.max + 1 };
}
export const addTalk = (e: Talk) => change(m.value.toast.added(e.title), () => pinInto(e));
export function removeTalk(e: Talk) {
  change(m.value.toast.removed(e.title), () => {
    me.pin = me.pin.filter((x) => x !== e.id);
    me.dec.push({ out: e.id, drop: true });
  });
}
export function setDayMax(day: number, n: number) {
  me.set.dayMax = { ...me.set.dayMax, [day]: Math.min(12, Math.max(0, n)) };
}

// ---------- dialogs ----------
export interface SheetAction {
  label: string;
  primary?: boolean;
  run: () => void;
}
export const sheet = shallowRef<{ talk: Talk; actions: SheetAction[] } | null>(null);
export const openTalk = (talk: Talk, actions: SheetAction[] = []) => (sheet.value = { talk, actions });

/** Id of the friend whose plan is open. */
export const friendSheet = shallowRef<string | null>(null);

export const shareDialog = reactive({ open: false, code: '' });
export const openShare = (code = '') => {
  shareDialog.code = code;
  shareDialog.open = true;
};
