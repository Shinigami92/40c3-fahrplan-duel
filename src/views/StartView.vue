<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import Chips from '../components/Chips.vue';
import PrefSlider from '../components/PrefSlider.vue';
import Stepper from '../components/Stepper.vue';
import TopNav from '../components/TopNav.vue';
import { dateTime, dayLabel, m } from '../i18n';
import { rooms, STYLE_KEYS, TOPIC_KEYS } from '../lib/engine';
import { cat, change, match, openTalk, st, why } from '../lib/model';
import { me } from '../lib/store';
import { shortcuts } from '../lib/prefs';
import { hm, langTag, sum } from '../lib/util';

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
  const s = m.value.start;
  return {
    tone: s.hintTone(ai.length, ai.filter((v) => v < 0).length, ai.filter((v) => v === 0).length, ai.filter((v) => v > 0).length),
    lang: s.hintLang(E.value.filter((e) => e.language === 'English').length, E.value.filter((e) => e.language === 'German').length),
    depth: s.hintDepth(E.value.filter((e) => tag(e.id).level === 1).length, E.value.filter((e) => tag(e.id).level === 3).length),
    live: s.hintLive(E.value.filter((e) => e.recorded === false).length),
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
  const t = m.value.start;
  if (!s.next) return t.goNone;
  if (s.final) return t.goFinal(s.maybes);
  return me.dec.length ? t.goKeep(sum(s.left)) : t.goStart(sum(s.left));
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
  change(m.value.start.erased, () => {
    me.dec = [];
    me.pin = [];
    me.set.dayMax = {};
  });
}
const fetched = computed(() => dateTime(cat.value.fetched));
</script>

<template>
  <div class="pad-safe min-h-dvh pb-0!">
    <div class="mx-auto max-w-[1100px]">
      <TopNav />
      <div class="px-1 pt-4 pb-6 md:pt-8 md:pb-10">
        <div class="mb-4 flex items-center gap-2.5" aria-hidden="true">
          <i class="block h-[58px] w-11 -rotate-6 rounded-lg bg-[#ffbc40] shadow-md" /><b class="font-display text-lg">vs</b><i class="block h-[58px] w-11 rotate-5 rounded-lg bg-[#15ada3] shadow-md" />
        </div>
        <h1 tabindex="-1" class="max-w-[16em] text-[clamp(38px,8vw,64px)] tracking-[-.02em]">{{ m.start.heroTitle }}</h1>
        <p class="mt-3 max-w-[38em] opacity-90 md:text-lg">{{ m.start.heroText }}</p>
      </div>

      <div class="grid gap-3 lg:grid-cols-2 lg:items-start">
        <div class="grid gap-3">
          <section class="sheet">
            <h2 class="mb-1 text-[22px]">{{ m.start.intoTitle }}</h2>
            <p class="text-mute mb-1.5 text-sm">{{ m.start.intoLead }}</p>
            <PrefSlider
              v-for="k in TOPIC_KEYS"
              :id="`p-${k}`"
              :key="k"
              :label="m.topics[k]"
              :count="topicCount(k)"
              :count-text="m.start.topicTalks(topicCount(k))"
              :model-value="me.set.p[k] || 0"
              :ends="m.topicEnds"
              :words="m.level"
              @update:model-value="setP(k, $event)"
            />
          </section>
          <section class="sheet">
            <h2 class="mb-1 text-[22px]">{{ m.start.styleTitle }}</h2>
            <PrefSlider
              v-for="k in STYLE_KEYS"
              :id="`p-${k}`"
              :key="k"
              :label="m.style[k].label"
              :model-value="me.set.p[k] || 0"
              :ends="m.style[k].ends"
              :words="m.style[k].words"
              :hint="hints[k]"
              @update:model-value="setP(k, $event)"
            />
          </section>
        </div>

        <div class="grid gap-3 lg:sticky lg:top-4">
          <section class="sheet">
            <h2 class="mb-1 text-[22px]">{{ m.start.bestTitle }}</h2>
            <ol>
              <li v-for="e in best" :key="e.id" class="border-line grid grid-cols-[3.2em_minmax(0,1fr)] gap-2.5 border-t py-2 text-[15px] first:border-t-0">
                <b class="font-display text-like">{{ match[e.id] }}%<span class="sr-only">{{ ` ${m.match}` }}</span></b>
                <button class="text-left hover:underline" @click="openTalk(e)">
                  <span :lang="langTag(e.language)">{{ e.title }}</span>
                  <small class="text-mute block text-[13px]">{{ m.day(e.day, hm(e.start)) }} · {{ why(e).join(' · ') || e.track }}</small>
                </button>
              </li>
            </ol>
          </section>

          <section class="sheet grid gap-4">
            <div>
              <h3 class="mb-2 font-sans text-[15px] font-semibold">{{ m.start.days }}</h3>
              <Chips
                :label="m.start.days"
                :items="cat.days.map((d) => ({ v: d.n, label: m.day(d.n, dayLabel(d.date)), n: E.filter((e) => e.day === d.n).length }))"
                :selected="(v) => !me.set.days || me.set.days.includes(v)"
                @toggle="toggle('days', $event, cat.days.map((d) => d.n))"
              />
            </div>
            <div>
              <h3 class="mb-2 font-sans text-[15px] font-semibold">{{ m.start.languages }}</h3>
              <Chips
                :label="m.start.languages"
                :items="cat.langs.map((l) => ({ v: l, label: m.langName[l] ?? l, n: E.filter((e) => e.language === l).length }))"
                :selected="(v) => !me.set.langs || me.set.langs.includes(v)"
                @toggle="toggle('langs', $event, cat.langs)"
              />
            </div>
            <div>
              <h3 class="mb-2 font-sans text-[15px] font-semibold">{{ m.start.stages }}</h3>
              <Chips :label="m.start.stages" :items="cat.rooms.map((r) => ({ v: r, label: r, n: E.filter((e) => e.room === r).length }))" :selected="(v) => rooms(cat, me).includes(v)" @toggle="toggleRoom" />
              <p v-if="extraRooms.length" class="text-mute mt-2.5 text-[13px]">
                {{ m.start.extraRooms(extraRooms.join(', ')) }}
              </p>
            </div>
            <div class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2.5">
              <label for="min" class="text-[15px] font-semibold">{{ m.start.skipBelow }}</label>
              <span class="text-mute text-[13px] font-semibold" aria-hidden="true">{{ m.start.minValue(me.set.min) }}</span>
              <input
                id="min"
                v-model.number="me.set.min"
                type="range"
                min="0"
                max="80"
                step="5"
                :aria-valuetext="m.start.minValue(me.set.min)"
                aria-describedby="min-hint"
                class="col-span-full h-9 w-full"
              />
              <span id="min-hint" class="text-mute col-span-full text-xs">{{
                me.set.min ? m.start.minHint(lowCount, st.play.length) : m.start.minOff
              }}</span>
            </div>
          </section>

          <section class="sheet grid gap-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h3 class="font-sans text-[15px] font-semibold">{{ m.start.perDay }}</h3>
              <Stepper v-model="me.set.max" :label="m.start.perDayLabel" @update:model-value="me.set.dayMax = {}" />
            </div>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <label for="buf" class="font-sans text-[15px] font-semibold">{{ m.start.breakBetween }}</label>
              <select id="buf" v-model.number="me.set.buf" class="bg-soft min-h-11 rounded-xl px-3">
                <option :value="0">{{ m.start.none }}</option>
                <option v-for="min in [5, 10, 15, 20]" :key="min" :value="min">{{ m.minutes(min) }}</option>
              </select>
            </div>
            <div class="hidden md:block">
              <label class="flex items-center justify-between gap-3 text-[15px] font-semibold">
                {{ m.start.shortcuts }}
                <input v-model="shortcuts" type="checkbox" class="size-5 accent-(--color-like)" aria-describedby="keys-hint" />
              </label>
              <p id="keys-hint" class="text-mute mt-1 text-xs">{{ m.start.shortcutsHint }}</p>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <span
                ><b>{{ me.dec.length }}</b> <span class="text-mute">{{ m.start.decisionsSoFar }}</span></span
              >
              <button class="btn btn-alt btn-sm" @click="reset">{{ resetArmed ? m.start.startOverConfirm : m.start.startOver }}</button>
            </div>
            <p class="text-mute text-[13px]">{{ m.start.source(E.length, fetched) }}</p>
          </section>
        </div>
      </div>
    </div>

    <div class="bg-brand sticky bottom-0 z-10 -mx-4 mt-4 px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-10px_24px_rgb(0_0_0/.18)]">
      <div class="mx-auto grid max-w-[1100px] gap-2 md:grid-cols-2">
        <button class="btn btn-main" :disabled="!st.next" @click="router.push('/duel')">{{ goLabel }}</button>
        <button class="btn btn-solid w-full" @click="router.push('/plan')">{{ m.common.seePlan }}</button>
      </div>
    </div>
  </div>
</template>
