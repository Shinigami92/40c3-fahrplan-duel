<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import Chips from '../components/Chips.vue';
import PrefSlider from '../components/PrefSlider.vue';
import Stepper from '../components/Stepper.vue';
import TopNav from '../components/TopNav.vue';
import { LEVEL, rooms, STYLE, TOPICS } from '../lib/engine';
import { cat, change, match, openTalk, st, why } from '../lib/model';
import { me } from '../lib/store';
import { hm, pl, sum } from '../lib/util';

const router = useRouter();
const E = computed(() => cat.value.events);
const tag = (id: string) => cat.value.tag[id];

function setP(k: string, v: number) {
  const p = { ...me.set.p };
  if (v) p[k] = v;
  else delete p[k];
  me.set.p = p;
}
const topicCount = (k: string) => E.value.filter((e) => tag(e.id).topics.includes(k)).length;
const hints = computed(() => {
  const ai = E.value.map((e) => tag(e.id).ai).filter((v): v is number => v != null);
  return {
    tone: `${ai.length} talks are about AI: ${ai.filter((v) => v < 0).length} critical, ${ai.filter((v) => v === 0).length} neutral, ${ai.filter((v) => v > 0).length} optimistic.`,
    lang: `${E.value.filter((e) => e.language === 'English').length} English, ${E.value.filter((e) => e.language === 'German').length} German.`,
    depth: `${E.value.filter((e) => tag(e.id).level === 1).length} accessible, ${E.value.filter((e) => tag(e.id).level === 3).length} deep technical.`,
    live: `${E.value.filter((e) => e.recorded === false).length} events are not recorded.`,
  } as Record<string, string>;
});

const best = computed(() =>
  st.value.play
    .slice()
    .sort((a, b) => match.value[b.id] - match.value[a.id])
    .slice(0, 5),
);

function toggle<T>(key: 'days' | 'langs', v: T, all: T[]) {
  let cur = ((me.set[key] as T[] | null) ?? all).slice();
  cur = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
  if (!cur.length) cur = all.slice();
  (me.set[key] as T[] | null) = cur.length === all.length ? null : cur;
}
function toggleRoom(r: string) {
  const cur = rooms(cat.value, me);
  const next = cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r];
  me.set.rooms = next.length ? next : null;
}
const extraRooms = computed(() => cat.value.rooms.filter((r) => !cat.value.mainRooms.includes(r)));
const lowCount = computed(() => st.value.play.filter((e) => match.value[e.id] < me.set.min).length);

const goLabel = computed(() => {
  const s = st.value;
  if (!s.next) return 'No clashes left to settle';
  if (s.final) return `Make final decisions · ${pl(s.maybes, 'maybe')}`;
  return `${me.dec.length ? 'Keep comparing' : 'Start comparing'} · about ${pl(sum(s.left), 'clash')}`;
});

const resetArmed = ref(false);
let resetTimer: ReturnType<typeof setTimeout> | undefined;
function reset() {
  if (!resetArmed.value) {
    resetArmed.value = true;
    resetTimer = setTimeout(() => (resetArmed.value = false), 3500);
    return;
  }
  clearTimeout(resetTimer);
  resetArmed.value = false;
  change('All decisions erased; preferences kept', () => {
    me.dec = [];
    me.pin = [];
    me.set.dayMax = {};
  });
}
const fetched = computed(() => new Date(cat.value.fetched).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }));
</script>

<template>
  <div class="pad-safe min-h-dvh pb-0!">
    <div class="mx-auto max-w-[1100px]">
      <TopNav />
      <div class="px-1 pt-4 pb-6 md:pt-8 md:pb-10">
        <div class="mb-4 flex items-center gap-2.5" aria-hidden="true">
          <i class="block h-[58px] w-11 -rotate-6 rounded-lg bg-[#ffbc40] shadow-md" /><b class="font-display text-lg">vs</b><i class="block h-[58px] w-11 rotate-5 rounded-lg bg-[#15ada3] shadow-md" />
        </div>
        <h1 class="max-w-[16em] text-[clamp(38px,8vw,64px)] tracking-[-.02em]">Two talks, one slot. You pick.</h1>
        <p class="mt-3 max-w-[38em] opacity-90 md:text-lg">
          Tell it what you like, then settle every clash in the 40C3 Fahrplan head-to-head. Not sure? Say maybe and decide at the end. You get a plan of a few talks per day, ready for
          your calendar.
        </p>
      </div>

      <div class="grid gap-3 lg:grid-cols-2 lg:items-start">
        <div class="grid gap-3">
          <section class="sheet">
            <h2 class="mb-1 text-[22px]">What you’re into</h2>
            <p class="text-mute mb-1.5 text-sm">Each talk gets a match score from these. It drives “Best match” and which talks fill your day.</p>
            <PrefSlider
              v-for="[k, n] in TOPICS"
              :id="`p-${k}`"
              :key="k"
              :label="`${n} · ${topicCount(k)}`"
              :model-value="me.set.p[k] || 0"
              :ends="['Skip', 'Neutral', 'Love it']"
              :words="LEVEL"
              @update:model-value="setP(k, $event)"
            />
          </section>
          <section class="sheet">
            <h2 class="mb-1 text-[22px]">Tone and style</h2>
            <PrefSlider
              v-for="s in STYLE"
              :id="`p-${s.k}`"
              :key="s.k"
              :label="s.label"
              :model-value="me.set.p[s.k] || 0"
              :ends="s.ends"
              :words="s.words"
              :hint="hints[s.k]"
              @update:model-value="setP(s.k, $event)"
            />
          </section>
        </div>

        <div class="grid gap-3 lg:sticky lg:top-4">
          <section class="sheet">
            <h2 class="mb-1 text-[22px]">Your best matches</h2>
            <ol>
              <li v-for="e in best" :key="e.id" class="border-line grid grid-cols-[3.2em_minmax(0,1fr)] gap-2.5 border-t py-2 text-[15px] first:border-t-0">
                <b class="font-display text-like">{{ match[e.id] }}%</b>
                <button class="text-left hover:underline" @click="openTalk(e)">
                  {{ e.title }}
                  <small class="text-mute block text-[13px]">Day {{ e.day }} · {{ hm(e.start) }} · {{ why(e).join(' · ') || e.track }}</small>
                </button>
              </li>
            </ol>
          </section>

          <section class="sheet grid gap-4">
            <div>
              <h3 class="mb-2 font-sans text-[15px] font-semibold">Days</h3>
              <Chips
                :items="cat.days.map((d) => ({ v: d.n, label: `Day ${d.n} · ${d.label}`, n: E.filter((e) => e.day === d.n).length }))"
                :selected="(v) => !me.set.days || me.set.days.includes(v)"
                @toggle="toggle('days', $event, cat.days.map((d) => d.n))"
              />
            </div>
            <div>
              <h3 class="mb-2 font-sans text-[15px] font-semibold">Languages</h3>
              <Chips
                :items="cat.langs.map((l) => ({ v: l, label: l, n: E.filter((e) => e.language === l).length }))"
                :selected="(v) => !me.set.langs || me.set.langs.includes(v)"
                @toggle="toggle('langs', $event, cat.langs)"
              />
            </div>
            <div>
              <h3 class="mb-2 font-sans text-[15px] font-semibold">Stages</h3>
              <Chips :items="cat.rooms.map((r) => ({ v: r, label: r, n: E.filter((e) => e.room === r).length }))" :selected="(v) => rooms(cat, me).includes(v)" @toggle="toggleRoom" />
              <p v-if="extraRooms.length" class="text-mute mt-2.5 text-[13px]">
                {{ extraRooms.join(', ') }}: live music, readings and shows listed only in the hub. Off unless you switch it on.
              </p>
            </div>
            <div class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2.5">
              <label for="min" class="text-[15px] font-semibold">Skip talks below</label>
              <output for="min" class="text-mute text-[13px] font-semibold">{{ me.set.min ? `${me.set.min}% match` : 'off' }}</output>
              <input id="min" v-model.number="me.set.min" type="range" min="0" max="80" step="5" class="col-span-full h-9 w-full" />
              <span class="text-mute col-span-full text-xs">{{
                me.set.min ? `${lowCount} of ${st.play.length} talks are skipped without asking.` : 'Off: every talk takes part in the duels.'
              }}</span>
            </div>
          </section>

          <section class="sheet grid gap-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h3 class="font-sans text-[15px] font-semibold">Talks per day, at most</h3>
              <Stepper v-model="me.set.max" label="talks per day" @update:model-value="me.set.dayMax = {}" />
            </div>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <label for="buf" class="font-sans text-[15px] font-semibold">Break between talks</label>
              <select id="buf" v-model.number="me.set.buf" class="bg-soft min-h-11 rounded-xl px-3">
                <option :value="0">none</option>
                <option v-for="m in [5, 10, 15, 20]" :key="m" :value="m">{{ m }} min</option>
              </select>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <span
                ><b>{{ me.dec.length }}</b> <span class="text-mute">decisions so far</span></span
              >
              <button class="btn btn-alt btn-sm" @click="reset">{{ resetArmed ? 'Tap again to erase all decisions' : 'Start over' }}</button>
            </div>
            <p class="text-mute text-[13px]">
              {{ E.length }} events from the 40C3 Fahrplan and hub, fetched {{ fetched }}. Times are Hamburg time. Topics and AI tone are tagged by hand from each abstract. Everything is saved
              in this browser only.
            </p>
          </section>
        </div>
      </div>
    </div>

    <div class="bg-brand sticky bottom-0 z-10 -mx-4 mt-4 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-10px_24px_rgb(0_0_0/.18)]">
      <div class="mx-auto grid max-w-[1100px] gap-2 md:grid-cols-2">
        <button class="btn btn-main" :disabled="!st.next" @click="router.push('/duel')">{{ goLabel }}</button>
        <button class="btn btn-solid w-full" @click="router.push('/plan')">See my plan</button>
      </div>
    </div>
  </div>
</template>
