<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import Friends from '../components/Friends.vue';
import MiniRow from '../components/MiniRow.vue';
import RecIcon from '../components/RecIcon.vue';
import Stepper from '../components/Stepper.vue';
import TopNav from '../components/TopNav.vue';
import type { RestItem } from '../lib/engine';
import { buildIcs, downloadFile, gcal } from '../lib/ics';
import { addTalk, cat, decide, match, openTalk, plan, removeTalk, setDayMax, st, toast } from '../lib/model';
import { me } from '../lib/store';
import type { Talk } from '../lib/types';
import { hm, lang2, pl, sum } from '../lib/util';

const router = useRouter();
const all = computed(() => cat.value.days.flatMap((d) => plan.value[d.n].pick));
const open = computed(() => sum(st.value.left));
const ics = computed(() => buildIcs(all.value));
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
    await navigator.share({ files: [icsFile()], title: '40C3 talks' });
  } catch (err) {
    if ((err as Error).name !== 'AbortError') toast('Sharing failed; use Download');
  }
}
async function copyIcs() {
  try {
    await navigator.clipboard.writeText(ics.value);
    toast('Copied. Paste into a file named 40c3.ics');
  } catch {
    showIcs.value = true;
    toast('Select all and copy the text below');
  }
}

/** Talks still in the running, split into alternatives for each planned talk and ones that fit around the plan. */
const days = computed(() =>
  cat.value.days.map((d) => {
    const p = plan.value[d.n];
    const alt = new Map<string, RestItem[]>();
    const free: RestItem[] = [];
    for (const r of p.rest) {
      if (!r.clash.length) free.push(r);
      else {
        const k = r.clash[0].id;
        alt.set(k, [...(alt.get(k) ?? []), r]);
      }
    }
    free.sort((a, b) => match.value[b.e.id] - match.value[a.e.id]);
    return { d, p, alt, free };
  }),
);
const showAllFree = ref<Record<number, boolean>>({});
const FREE_LIMIT = 4;

const pinned = (e: Talk) => me.pin.includes(e.id);
const swapLabel = (r: RestItem) => (r.clash.length ? 'Swap in' : 'Add');
const restActions = (r: RestItem) => [
  { label: 'Not for me', run: () => decide({ out: r.e.id }, `“${r.e.title}” is out`) },
  { label: swapLabel(r), primary: true, run: () => addTalk(r.e) },
];
const planActions = (e: Talk) => [{ label: 'Remove from plan', run: () => removeTalk(e) }];
const bringBack = (e: Talk) => decide({ back: e.id }, `“${e.title}” is back in the running`);
const backActions = (e: Talk) => [
  { label: 'Bring back', run: () => bringBack(e) },
  { label: 'Take instead', primary: true, run: () => addTalk(e) },
];
</script>

<template>
  <div class="pad-safe min-h-dvh">
    <div class="mx-auto max-w-[1100px]">
      <TopNav>
        <button class="btn btn-ghost btn-sm" @click="router.push(st.next ? '/duel' : '/')">{{ st.next ? 'Compare' : 'Settings' }}</button>
      </TopNav>
      <h1 class="mt-4 mb-2 text-[clamp(32px,7vw,52px)]">Your plan</h1>
      <p class="mb-4 text-[15px] opacity-90">
        {{ pl(all.length, 'talk') }} over {{ pl(cat.days.filter((d) => plan[d.n].pick.length).length, 'day') }}.
        {{ open ? `About ${pl(open, 'clash')} still undecided; until you compare them, match scores decide.` : 'Every clash is settled.' }}
      </p>

      <div class="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section class="sheet">
          <h2 class="mb-3 text-[20px]">Calendar</h2>
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-pick flex-[1_1_140px]" :disabled="!all.length" @click="downloadIcs">Download .ics</button>
            <button v-if="canShareFile" class="btn btn-alt flex-[1_1_140px]" :disabled="!all.length" @click="shareIcs">Share .ics</button>
            <button class="btn btn-alt flex-[1_1_140px]" :disabled="!all.length" @click="copyIcs">Copy .ics text</button>
          </div>
          <p class="text-mute mt-2.5 text-[13px]">
            On iPhone, opening the .ics offers “Add All”; pick your Google calendar there if your Google account is in the iOS Calendar app. Or import the file at calendar.google.com →
            Settings → Import &amp; export. Each planned talk also has its own Google Calendar link.
          </p>
          <textarea v-if="showIcs" class="field mt-2.5 h-36 font-mono text-xs" readonly :value="ics" aria-label="Calendar file text" />
        </section>
        <section class="sheet flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-[20px]">Talks per day</h2>
            <Stepper v-model="me.set.max" label="talks per day, all days" @update:model-value="me.set.dayMax = {}" />
          </div>
          <p class="text-mute text-[13px]">
            Sets every day at once. Change single days next to each day. Tap <b class="text-ink">Add</b>, <b class="text-ink">Swap in</b> or <b class="text-ink">Take</b> to put any talk into your plan, even one that lost a duel.
          </p>
        </section>
      </div>

      <div class="mt-3 grid items-start gap-3 lg:grid-cols-2">
        <section v-for="{ d, p, alt, free } in days" :key="d.n" class="sheet" :aria-labelledby="`day-${d.n}`">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 :id="`day-${d.n}`" class="text-[22px]">Day {{ d.n }} · {{ d.label }}</h2>
            <Stepper :model-value="p.max" :min="0" :label="`talks on day ${d.n}`" @update:model-value="setDayMax(d.n, $event)" />
          </div>
          <p class="text-mute mt-1 mb-2 text-sm">
            {{ p.pick.length }} planned, at most {{ p.max }}<template v-if="p.open">
              · about {{ pl(p.open, 'clash') }} left · <RouterLink to="/duel" class="text-like font-semibold">compare</RouterLink></template
            >
          </p>

          <p v-if="!p.pick.length" class="text-mute py-2 text-[15px]">Nothing planned for this day.</p>
          <ol>
            <li v-for="e in p.pick" :key="e.id" class="border-line border-t py-3 first:border-t-0">
              <div class="grid grid-cols-[52px_minmax(0,1fr)] gap-x-3">
                <span class="font-display text-[17px] leading-tight font-bold"
                  >{{ hm(e.start) }}<small class="text-mute block font-sans text-[13px] font-medium">{{ hm(e.end) }}</small></span
                >
                <div>
                  <button class="text-left text-base leading-snug font-semibold [overflow-wrap:anywhere] hover:underline" @click="openTalk(e, planActions(e))">
                    <i class="mr-1.5 inline-block size-2.5 rounded-full align-[1px]" :style="{ background: e.color }" />{{ e.title }}
                  </button>
                  <span v-if="pinned(e)" class="bg-soft ml-1.5 rounded-full px-2 py-px align-[2px] text-[11px] font-bold">added by you</span>
                  <p class="text-mute mt-0.5 text-[13px]">
                    {{ match[e.id] }}% match<template v-if="st.wins[e.id]"> · won {{ pl(st.wins[e.id], 'duel') }}</template> · {{ e.room }} · {{ lang2(e.language) }}
                    <span v-if="e.recorded === false" class="text-live inline-flex items-center gap-1">· <RecIcon off /> not recorded</span>
                    <template v-if="e.speakers"> · {{ e.speakers }}</template>
                  </p>
                  <Friends :id="e.id" />
                  <div class="mt-2 flex flex-wrap gap-1.5">
                    <a class="btn btn-alt btn-sm" :href="gcal(e)" target="_blank" rel="noopener">Google Cal ↗</a>
                    <button class="btn btn-alt btn-sm" @click="removeTalk(e)">Remove</button>
                  </div>
                </div>
              </div>
              <details v-if="alt.get(e.id)?.length" class="bg-soft mt-2.5 ml-[64px] rounded-xl px-3">
                <summary class="text-like flex min-h-10 cursor-pointer items-center text-sm font-semibold">
                  {{ pl(alt.get(e.id)!.length, 'other talk') }} at this time
                </summary>
                <ul class="pb-1">
                  <MiniRow v-for="r in alt.get(e.id)" :key="r.e.id" :talk="r.e" :actions="restActions(r)">
                    <button class="btn btn-pick btn-sm px-3" :aria-label="`Swap in ${r.e.title}`" @click="addTalk(r.e)">Swap in</button>
                  </MiniRow>
                </ul>
              </details>
            </li>
          </ol>

          <div v-if="free.length" class="border-line mt-1 border-t pt-3">
            <h3 class="mb-1 font-sans text-[15px] font-semibold">Fits around your plan <span class="text-mute font-normal">· {{ free.length }}</span></h3>
            <ul>
              <MiniRow v-for="r in showAllFree[d.n] ? free : free.slice(0, FREE_LIMIT)" :key="r.e.id" :talk="r.e" :actions="restActions(r)">
                <button class="btn btn-pick btn-sm px-3" :aria-label="`Add ${r.e.title}`" @click="addTalk(r.e)">+ Add</button>
              </MiniRow>
            </ul>
            <button v-if="free.length > FREE_LIMIT" class="text-like min-h-10 text-sm font-semibold" @click="showAllFree[d.n] = !showAllFree[d.n]">
              {{ showAllFree[d.n] ? 'Show fewer' : `Show all ${free.length}` }}
            </button>
          </div>

          <details v-if="p.gone.length" class="border-line mt-2 border-t">
            <summary class="text-like flex min-h-11 cursor-pointer items-center text-[15px] font-semibold">Out ({{ p.gone.length }})</summary>
            <p class="text-mute -mt-1 mb-1 text-xs">Lost a duel or skipped. <b class="text-ink">Take</b> puts one straight into your plan; tap a title to bring it back for another duel instead.</p>
            <ul>
              <MiniRow v-for="g in p.gone" :key="g.e.id" :talk="g.e" :note="g.why" :actions="backActions(g.e)">
                <button class="btn btn-pick btn-sm px-3" :aria-label="`Take ${g.e.title} instead`" title="Put it in your plan" @click="addTalk(g.e)">Take</button>
              </MiniRow>
            </ul>
          </details>
        </section>
      </div>
      <p class="my-5 text-center text-[13px] opacity-80">Didn’t fit? Most talks are recorded and appear on media.ccc.de shortly after.</p>
    </div>
  </div>
</template>
