<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { useRouter } from 'vue-router';
import FlyToggle from '../components/FlyToggle.vue';
import Friends from '../components/Friends.vue';
import MiniRow from '../components/MiniRow.vue';
import LangTag from '../components/LangTag.vue';
import LiveBadge from '../components/LiveBadge.vue';
import RecIcon from '../components/RecIcon.vue';
import Stepper from '../components/Stepper.vue';
import TimeRange from '../components/TimeRange.vue';
import TopNav from '../components/TopNav.vue';
import { dayLabel, m } from '../i18n';
import { overlap, stayTalks, type GoneItem, type RestItem } from '../lib/engine';
import { minsUntil, now, phase, progress } from '../lib/clock';
import { buildIcs, downloadFile, gcal } from '../lib/ics';
import { addTalk, cat, dayOver, decide, during, friendPlans, friendSheet, match, onTheFly, openTalk, plan, removeTalk, setDayMax, st, toast, today, toggleOpt } from '../lib/model';
import { me } from '../lib/store';
import type { Talk } from '../lib/types';
import { hm, langTag, ms, sum } from '../lib/util';

const router = useRouter();
const all = computed(() => cat.value.days.flatMap((d) => plan.value[d.n].pick));
const open = computed(() => sum(st.value.left));
const ics = computed(() => buildIcs(all.value, onTheFly.value));
const icsFile = () => new File([ics.value], '40c3-my-talks.ics', { type: 'text/calendar' });
const canShareFile = (() => {
  try {
    return !!navigator.canShare?.({ files: [new File([''], 'x.ics', { type: 'text/calendar' })] });
  } catch {
    return false;
  }
})();
const showIcs = ref(false);

function downloadIcs() {
  downloadFile('40c3-my-talks.ics', ics.value, 'text/calendar;charset=utf-8');
}
async function shareIcs() {
  try {
    await navigator.share({ files: [icsFile()], title: m.value.plan.icsShareTitle });
  } catch (err) {
    if ((err as Error).name !== 'AbortError') toast(m.value.plan.icsShareFailed);
  }
}
async function copyIcs() {
  try {
    await navigator.clipboard.writeText(ics.value);
    toast(m.value.plan.icsCopied);
  } catch {
    showIcs.value = true;
    toast(m.value.plan.icsSelect);
  }
}

/** Talks still in the running, split into alternatives for each planned talk and ones that fit around the plan. */
const days = computed(() =>
  cat.value.days.map((d) => {
    const p = plan.value[d.n];
    const alt = new Map<string, RestItem[]>();
    const free: RestItem[] = [];
    for (const r of p.rest) {
      if (ms(r.e.end) <= now.value) continue; // too late for those
      if (!r.clash.length) {
        if (!me.opt.includes(r.e.id)) free.push(r);
      }
      else {
        const k = r.clash[0].id;
        alt.set(k, [...(alt.get(k) ?? []), r]);
      }
    }
    free.sort((a, b) => match.value[b.e.id] - match.value[a.e.id]);
    const fly = onTheFly.value.filter((e) => e.day === d.n).map((e) => ({ e, clash: p.pick.filter((x) => overlap(x, e, st.value.buf)) }));
    const stay = new Map<string, RestItem[]>();
    for (const [id, list] of stayTalks(cat.value, p.pick, st.value)) {
      stay.set(id, list.filter((e) => ms(e.end) > now.value).map((e) => ({ e, clash: p.pick.filter((x) => overlap(x, e, st.value.buf)) })));
    }
    return { d, p, alt, free, fly, stay };
  }),
);
const showAllFree = ref<Record<number, boolean>>({});

// ---------- during the congress ----------
const liveNow = computed(() => all.value.filter((e) => phase(e) === 'live'));
const nextUp = computed(() => all.value.find((e) => ms(e.start) > now.value));
const flyNow = computed(() => onTheFly.value.filter((e) => ms(e.end) > now.value && ms(e.start) <= now.value + 3600e3));
/** Each friend with the talk they are in or have next, soonest first. */
const friendsNow = computed(() =>
  friendPlans.value
    .map((f) => ({ id: f.id, name: f.name, e: f.talks.find((e) => ms(e.end) > now.value) }))
    .sort((a, b) => (a.e ? ms(a.e.start) : Number.MAX_SAFE_INTEGER) - (b.e ? ms(b.e.start) : Number.MAX_SAFE_INTEGER)),
);
const showAllFriends = ref(false);
/** Days that are over are shown as one line unless opened. */
const showPast = ref<Record<number, boolean>>({});
const jumpToday = () => {
  const h = document.getElementById(`day-${today.value}`);
  h?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  h?.focus({ preventScroll: true });
};
const FREE_LIMIT = 4;

const pinned = (e: Talk) => me.pin.includes(e.id);
/** These actions remove the button that was pressed: carry on from that day's heading instead of the page top. */
async function keep(e: Talk, fn: () => void) {
  fn();
  await nextTick();
  const a = document.activeElement;
  if (!a || a === document.body) document.getElementById(`day-${e.day}`)?.focus({ preventScroll: true });
}
const add = (e: Talk) => keep(e, () => addTalk(e));
const remove = (e: Talk) => keep(e, () => removeTalk(e));
const restActions = (r: RestItem) => [
  { label: m.value.common.notForMe, run: () => keep(r.e, () => decide({ out: r.e.id }, m.value.toast.isOut(r.e.title))) },
  { label: r.clash.length ? m.value.plan.swapIn : m.value.plan.addPlain, primary: true, run: () => add(r.e) },
];
const fly = (e: Talk) => keep(e, () => toggleOpt(e));
const flyActions = (r: RestItem) => [
  { label: m.value.plan.flyRemove, run: () => fly(r.e) },
  { label: r.clash.length ? m.value.plan.swapIn : m.value.plan.addPlain, primary: true, run: () => add(r.e) },
];
const planActions = (e: Talk) => [{ label: m.value.plan.removeFromPlan, run: () => remove(e) }];
const bringBack = (e: Talk) => keep(e, () => decide({ back: e.id }, m.value.toast.isBack(e.title)));
const backActions = (e: Talk) => [
  { label: m.value.plan.bringBack, run: () => bringBack(e) },
  { label: m.value.plan.takeInstead, primary: true, run: () => add(e) },
];
function goneWhy(g: GoneItem) {
  const w = m.value.plan.why;
  if (g.why === 'lost') return w.lost(g.other?.title ?? '');
  if (g.why === 'neither') return w.neither(g.other?.title ?? '');
  if (g.why === 'low') return w.low(me.set.min, match.value[g.e.id]);
  return w[g.why];
}
</script>

<template>
  <div class="pad-safe min-h-dvh">
    <div class="mx-auto max-w-[1100px]">
      <TopNav>
        <button class="btn btn-ghost btn-sm" @click="router.push(st.next ? '/duel' : '/')">{{ st.next ? m.common.compare : m.common.settings }}</button>
      </TopNav>
      <h1 tabindex="-1" class="mt-4 mb-2 text-[clamp(32px,7vw,52px)]">{{ m.plan.title }}</h1>
      <p class="mb-4 text-[15px] opacity-90">
        {{ m.plan.summary(all.length, cat.days.filter((d) => plan[d.n].pick.length).length) }}
        <template v-if="onTheFly.length">{{ m.plan.flyCount(onTheFly.length) }}</template>
        {{ open ? m.plan.open(open) : m.plan.settled }}
      </p>

      <section v-if="during" class="sheet mb-3" aria-labelledby="now-title">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 id="now-title" class="text-[22px]">{{ m.now.title }}</h2>
          <button v-if="today" class="text-like min-h-10 text-sm font-semibold" @click="jumpToday">{{ m.now.today }}</button>
        </div>
        <ul>
          <li v-for="e in liveNow" :key="e.id" class="border-line border-t py-2.5 first:border-t-0">
            <button class="w-full text-left" @click="openTalk(e, planActions(e))">
              <LiveBadge />{{ ' ' }}<span class="ml-1 font-semibold" :lang="langTag(e.language)">{{ e.title }}</span>
              <span class="text-mute block text-sm">{{ e.room }} · {{ m.now.endsIn(m.now.mins(minsUntil(e.end))) }}</span>
              <span class="bg-soft mt-1.5 block h-1.5 overflow-hidden rounded-full" aria-hidden="true"
                ><span class="bg-like block h-full rounded-full" :style="{ width: `${progress(e)}%` }"
              /></span>
            </button>
          </li>
          <li v-if="!liveNow.length" class="text-mute py-1 text-[15px]">{{ nextUp ? m.now.nothing : m.now.noneLeft }}</li>
          <li v-if="nextUp" class="border-line border-t py-2.5">
            <button class="w-full text-left" @click="openTalk(nextUp, planActions(nextUp))">
              <span class="text-mute text-xs font-bold tracking-wide uppercase">{{ m.now.next }}</span>
              <span class="block font-semibold" :lang="langTag(nextUp.language)">{{ nextUp.title }}</span>
              <span class="text-mute block text-sm">{{ m.now.startsIn(m.now.mins(minsUntil(nextUp.start))) }} · {{ hm(nextUp.start) }} · {{ nextUp.room }}</span>
            </button>
          </li>
        </ul>
        <template v-if="flyNow.length">
          <h3 class="border-line mt-1 border-t pt-3 font-sans text-[15px] font-semibold">{{ m.now.fly }}</h3>
          <ul>
            <MiniRow v-for="e in flyNow" :key="e.id" :talk="e" :actions="flyActions({ e, clash: [] })">
              <button class="btn btn-pick btn-sm px-3" :aria-label="m.plan.addAria(e.title)" @click="add(e)">{{ m.plan.add }}</button>
            </MiniRow>
          </ul>
        </template>
        <template v-if="friendsNow.length">
          <h3 class="border-line mt-1 border-t pt-3 font-sans text-[15px] font-semibold">{{ m.now.friends }}</h3>
          <ul>
            <li v-for="f in showAllFriends ? friendsNow : friendsNow.slice(0, FREE_LIMIT)" :key="f.id" class="border-line border-t py-2 first:border-t-0">
              <button class="flex min-h-11 w-full items-center gap-3 text-left" @click="friendSheet = f.id">
                <span class="min-w-0 flex-1">
                  <span class="block text-sm font-bold">{{ f.name }}<template v-if="f.e && phase(f.e) === 'live'">{{ ' ' }}<LiveBadge class="ml-1" /></template></span>
                  <template v-if="f.e">
                    <span class="block text-[15px] leading-snug hyphens-auto [overflow-wrap:anywhere]" :lang="langTag(f.e.language)">{{ f.e.title }}</span>
                    <span class="text-mute block text-xs"
                      >{{ phase(f.e) === 'live' ? m.now.endsIn(m.now.mins(minsUntil(f.e.end))) : `${m.now.startsIn(m.now.mins(minsUntil(f.e.start)))} · ${hm(f.e.start)}` }} · {{ f.e.room }}</span
                    >
                  </template>
                  <span v-else class="text-mute block text-xs">{{ m.friend.nothingLeft }}</span>
                </span>
                <span class="text-like shrink-0 text-sm font-semibold">{{ m.friend.see }}</span>
              </button>
            </li>
          </ul>
          <button v-if="friendsNow.length > FREE_LIMIT" class="text-like min-h-10 text-sm font-semibold" @click="showAllFriends = !showAllFriends">
            {{ showAllFriends ? m.plan.showFewer : m.plan.showAll(friendsNow.length) }}
          </button>
        </template>
      </section>

      <div class="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section class="sheet">
          <h2 class="mb-3 text-[20px]">{{ m.plan.calendar }}</h2>
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-pick flex-[1_1_140px]" :disabled="!all.length" @click="downloadIcs">{{ m.plan.downloadIcs }}</button>
            <button v-if="canShareFile" class="btn btn-alt flex-[1_1_140px]" :disabled="!all.length" @click="shareIcs">{{ m.plan.shareIcs }}</button>
            <button class="btn btn-alt flex-[1_1_140px]" :disabled="!all.length" @click="copyIcs">{{ m.plan.copyIcs }}</button>
          </div>
          <p class="text-mute mt-2.5 text-[13px]">{{ m.plan.icsNote }}</p>
          <textarea v-if="showIcs" class="field mt-2.5 h-36 font-mono text-xs" readonly :value="ics" :aria-label="m.plan.icsText" />
        </section>
        <section class="sheet flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-[20px]">{{ m.plan.perDay }}</h2>
            <Stepper v-model="me.set.max" :label="m.plan.perDayLabel" @update:model-value="me.set.dayMax = {}" />
          </div>
          <p class="text-mute text-[13px]">{{ m.plan.perDayNote }}</p>
        </section>
      </div>

      <div class="mt-3 grid items-start gap-3 lg:grid-cols-2">
        <section v-for="{ d, p, alt, free, fly: flyList, stay } in days" :key="d.n" class="sheet" :aria-labelledby="`day-${d.n}`">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 :id="`day-${d.n}`" tabindex="-1" class="text-[22px]">{{ m.day(d.n, dayLabel(d.date)) }}</h2>
            <Stepper :model-value="p.max" :min="0" :label="m.plan.dayLabel(d.n)" @update:model-value="setDayMax(d.n, $event)" />
          </div>
          <p v-if="dayOver[d.n] && !showPast[d.n]" class="text-mute mt-1 flex flex-wrap items-center gap-x-2 text-sm">
            {{ m.now.dayOver(p.pick.length) }}
            <button class="text-like min-h-10 font-semibold" :aria-expanded="false" @click="showPast[d.n] = true">{{ m.now.show }}</button>
          </p>
          <template v-else>
          <button v-if="dayOver[d.n]" class="text-like min-h-10 text-sm font-semibold" :aria-expanded="true" @click="showPast[d.n] = false">{{ m.now.hide }}</button>
          <p class="text-mute mt-1 mb-2 text-sm">
            {{ m.plan.planned(p.pick.length, p.max) }}<template v-if="p.open">
              · {{ m.plan.aboutLeft(p.open) }} · <RouterLink to="/duel" class="text-like font-semibold">{{ m.plan.compareLink }}</RouterLink></template
            >
          </p>

          <p v-if="!p.pick.length" class="text-mute py-2 text-[15px]">{{ m.plan.nothing }}</p>
          <ol>
            <template v-for="e in p.pick" :key="e.id">
            <li
              class="border-line border-t py-3 first:border-t-0"
              :class="{ 'text-mute grayscale [&_.text-ink]:text-mute': phase(e) === 'past', 'border-l-like -ml-3 border-l-4 pl-2': phase(e) === 'live' }"
            >
              <div class="grid grid-cols-[52px_minmax(0,1fr)] gap-x-3">
                <TimeRange :start="e.start" :end="e.end" big />
                <div>
                  <button class="text-left text-base leading-snug font-semibold hyphens-auto [overflow-wrap:anywhere] hover:underline" @click="openTalk(e, planActions(e))">
                    <span v-if="phase(e) === 'past'" class="sr-only">{{ m.now.ended }}: </span
                    ><i class="mr-1.5 inline-block size-2.5 rounded-full align-[1px]" :style="{ background: e.color }" /><span :lang="langTag(e.language)">{{ e.title }}</span>
                  </button>
                  <LiveBadge v-if="phase(e) === 'live'" class="ml-1.5" />
                  <span v-if="pinned(e)" class="bg-soft ml-1.5 rounded-full px-2 py-px align-[2px] text-[11px] font-bold">{{ m.plan.addedByYou }}</span>
                  <p class="text-mute mt-0.5 text-[13px]">
                    {{ m.matchPct(match[e.id]) }}<template v-if="st.wins[e.id]"> · {{ m.plan.won(st.wins[e.id]) }}</template> · {{ e.room }} · <LangTag :lang="e.language" />
                    <span v-if="e.recorded === false" class="text-live inline-flex items-center gap-1">· <RecIcon off /> {{ m.common.notRecordedShort }}</span>
                    <template v-if="e.speakers"> · {{ e.speakers }}</template>
                  </p>
                  <p v-if="phase(e) === 'live'" class="text-like mt-0.5 text-[13px] font-semibold">{{ m.now.endsIn(m.now.mins(minsUntil(e.end))) }}</p>
                  <Friends :id="e.id" />
                  <div v-if="phase(e) !== 'past'" class="mt-2 flex flex-wrap gap-1.5">
                    <a class="btn btn-alt btn-sm" :href="gcal(e)" target="_blank" rel="noopener">{{ m.plan.gcal }}<span class="sr-only">: <span :lang="langTag(e.language)">{{ e.title }}</span></span></a>
                    <button class="btn btn-alt btn-sm" @click="remove(e)">{{ m.plan.remove }}<span class="sr-only">: <span :lang="langTag(e.language)">{{ e.title }}</span></span></button>
                  </div>
                </div>
              </div>
              <details v-if="alt.get(e.id)?.length" class="bg-soft mt-2.5 ml-[64px] rounded-xl px-3">
                <summary class="text-like flex min-h-10 cursor-pointer items-center text-sm font-semibold">
                  {{ m.plan.otherAtTime(alt.get(e.id)!.length) }}
                </summary>
                <ul class="pb-1">
                  <MiniRow v-for="r in alt.get(e.id)" :key="r.e.id" :talk="r.e" :actions="restActions(r)">
                    <button class="btn btn-pick btn-sm px-3" :aria-label="m.plan.swapInAria(r.e.title)" @click="add(r.e)">{{ m.plan.swapIn }}</button>
                  </MiniRow>
                </ul>
              </details>
            </li>
            <!-- not planned, but in the same room between two planned talks -->
            <li v-for="r in stay.get(e.id)" :key="r.e.id" class="border-mute/50 text-mute grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-dashed py-2">
              <TimeRange :start="r.e.start" :end="r.e.end" />
              <button class="min-w-0 text-left" @click="openTalk(r.e, restActions(r))">
                <span class="block text-xs font-semibold">{{ m.plan.stay(r.e.room) }}</span>
                <span class="block text-[15px] leading-snug hyphens-auto [overflow-wrap:anywhere] hover:underline"
                  ><i class="mr-1.5 inline-block size-2.5 rounded-full border-2 align-[1px]" :style="{ borderColor: r.e.color }" /><span :lang="langTag(r.e.language)">{{ r.e.title }}</span
                  ><template v-if="phase(r.e) === 'live'">{{ ' ' }}<LiveBadge class="ml-1" /></template
                ></span>
                <span class="block text-xs">{{ m.matchPct(match[r.e.id]) }} · <LangTag :lang="r.e.language" /></span>
                <Friends :id="r.e.id" />
              </button>
              <button v-if="r.clash.length" class="btn btn-alt btn-sm px-3" :aria-label="m.plan.swapInAria(r.e.title)" @click="add(r.e)">{{ m.plan.swapIn }}</button>
              <button v-else class="btn btn-alt btn-sm px-3" :aria-label="m.plan.addAria(r.e.title)" @click="add(r.e)">{{ m.plan.add }}</button>
            </li>
            </template>
          </ol>

          <div v-if="flyList.length" class="border-line mt-1 border-t pt-3">
            <h3 class="font-sans text-[15px] font-semibold">
              {{ m.plan.fly }}
              <span class="text-mute font-normal"><span aria-hidden="true">· {{ flyList.length }}</span><span class="sr-only">({{ m.plural.talks(flyList.length) }})</span></span>
            </h3>
            <p class="text-mute mb-1 text-xs">{{ m.plan.flyNote }}</p>
            <ul>
              <MiniRow v-for="r in flyList" :key="r.e.id" :talk="r.e" :note="r.clash.length ? m.plan.flyOverlaps(r.clash[0].title) : undefined" :actions="flyActions(r)">
                <span class="flex flex-col items-end gap-1.5 sm:flex-row sm:items-center">
                  <FlyToggle :talk="r.e" @toggle="fly(r.e)" />
                  <button v-if="r.clash.length" class="btn btn-pick btn-sm px-3" :aria-label="m.plan.swapInAria(r.e.title)" @click="add(r.e)">{{ m.plan.swapIn }}</button>
                  <button v-else class="btn btn-pick btn-sm px-3" :aria-label="m.plan.addAria(r.e.title)" @click="add(r.e)">{{ m.plan.add }}</button>
                </span>
              </MiniRow>
            </ul>
          </div>

          <div v-if="free.length" class="border-line mt-1 border-t pt-3">
            <h3 class="mb-1 font-sans text-[15px] font-semibold">{{ m.plan.fits }} <span class="text-mute font-normal"><span aria-hidden="true">· {{ free.length }}</span><span class="sr-only">({{ m.plural.talks(free.length) }})</span></span></h3>
            <ul>
              <MiniRow v-for="r in showAllFree[d.n] ? free : free.slice(0, FREE_LIMIT)" :key="r.e.id" :talk="r.e" :actions="restActions(r)">
                <span class="flex flex-col items-end gap-1.5 sm:flex-row sm:items-center">
                  <FlyToggle :talk="r.e" @toggle="fly(r.e)" />
                  <button class="btn btn-pick btn-sm px-3" :aria-label="m.plan.addAria(r.e.title)" @click="add(r.e)">{{ m.plan.add }}</button>
                </span>
              </MiniRow>
            </ul>
            <button v-if="free.length > FREE_LIMIT" class="text-like min-h-10 text-sm font-semibold" @click="showAllFree[d.n] = !showAllFree[d.n]">
              {{ showAllFree[d.n] ? m.plan.showFewer : m.plan.showAll(free.length) }}
            </button>
          </div>

          <details v-if="p.gone.length" class="border-line mt-2 border-t">
            <summary class="text-like flex min-h-11 cursor-pointer items-center text-[15px] font-semibold">{{ m.plan.out(p.gone.length) }}</summary>
            <p class="text-mute -mt-1 mb-1 text-xs">{{ m.plan.outNote }}</p>
            <ul>
              <MiniRow v-for="g in p.gone" :key="g.e.id" :talk="g.e" :note="goneWhy(g)" :actions="backActions(g.e)">
                <button class="btn btn-pick btn-sm px-3" :aria-label="m.plan.takeAria(g.e.title)" :title="m.plan.takeTitle" @click="add(g.e)">{{ m.plan.take }}</button>
              </MiniRow>
            </ul>
          </details>
          </template>
        </section>
      </div>
      <p class="my-5 text-center text-[13px] opacity-80">{{ m.plan.footer }}</p>
    </div>
  </div>
</template>
