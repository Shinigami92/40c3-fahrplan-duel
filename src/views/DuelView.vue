<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import DuelCard from '../components/DuelCard.vue';
import { dayLabel, m } from '../i18n';
import { overlapMin } from '../lib/engine';
import { cat, match, openTalk, sheet, shareDialog, st, toast } from '../lib/model';
import { shortcuts } from '../lib/prefs';
import { me } from '../lib/store';
import type { Decision, Talk } from '../lib/types';
import { sum } from '../lib/util';

const router = useRouter();
const anim = ref<Record<string, 'won' | 'lost'>>({});
let busy = false;
/** Announced to screen readers when the next pair comes up. */
const live = ref('');

const cur = computed(() => st.value.next);
const total = computed(() => sum(st.value.left));
const duels = computed(() => me.dec.filter((d) => 'a' in d).length);
const progress = computed(() => (duels.value + total.value ? (duels.value / (duels.value + total.value)) * 100 : 100));
const day = computed(() => (cur.value ? cat.value.days.find((d) => d.n === cur.value![0].day) : undefined));
const om = computed(() => (cur.value ? overlapMin(cur.value[0], cur.value[1]) : 0));

function commit(d: Decision, marks: Record<string, 'won' | 'lost'>) {
  if (!cur.value || busy) return;
  busy = true;
  trackFocus();
  anim.value = marks;
  setTimeout(() => {
    me.dec.push(d);
    anim.value = {};
    busy = false;
  }, 220);
}
function choose(winner: string | null) {
  if (!cur.value) return;
  const [A, B] = cur.value;
  commit({ a: A.id, b: B.id, w: winner }, winner === null ? { [A.id]: 'lost', [B.id]: 'lost' } : { [winner]: 'won', [winner === A.id ? B.id : A.id]: 'lost' });
}
const notForMe = (id: string) => commit({ out: id }, { [id]: 'lost' });
function maybe() {
  if (!cur.value || st.value.final) return;
  const [A, B] = cur.value;
  commit({ maybe: [A.id, B.id] }, { [A.id]: 'lost', [B.id]: 'lost' });
}
function bestMatch() {
  if (!cur.value) return;
  const [A, B] = cur.value;
  choose(match.value[B.id] > match.value[A.id] ? B.id : A.id);
}
function undo() {
  if (!me.dec.length || busy) return;
  trackFocus();
  me.dec.pop();
  toast(m.value.duel.tookBack);
}
const info = (e: Talk) =>
  openTalk(e, [
    { label: m.value.common.notForMe, run: () => notForMe(e.id) },
    { label: m.value.common.thisOne, primary: true, run: () => choose(e.id) },
  ]);

function onKey(ev: KeyboardEvent) {
  if (!shortcuts.value || ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey || sheet.value || shareDialog.open) return;
  if ((ev.target as HTMLElement).closest('input,select,textarea,[contenteditable]')) return;
  const k = ev.key.toLowerCase();
  const c = cur.value;
  if (k === 'backspace') undo();
  else if (!c) return;
  else if (k === 'arrowleft' || k === '1') choose(c[0].id);
  else if (k === 'arrowright' || k === '2') choose(c[1].id);
  else if (k === 'n') choose(null);
  else if (k === 'm') bestMatch();
  else if (k === 'l') maybe();
  else return;
  ev.preventDefault();
}
onMounted(() => addEventListener('keydown', onKey));
onBeforeUnmount(() => removeEventListener('keydown', onKey));

// Focus: a decision replaces the cards, and with them the button that was pressed.
// Put focus on the next pair's first title so keyboard and screen reader users carry on there;
// if focus was somewhere that stays (the middle buttons, or nowhere), only announce the new pair.
let focusWas: Element | null = null;
const trackFocus = () => (focusWas = document.activeElement);
watch(cur, async (c, old) => {
  window.scrollTo(0, 0);
  if (!old && !focusWas) return;
  if (c && old && c[0].id === old[0].id && c[1].id === old[1].id) return;
  await nextTick();
  const lost = focusWas && focusWas !== document.body && !focusWas.isConnected;
  focusWas = null;
  if (lost) document.getElementById(c ? 'duel-a' : 'duel-done')?.focus({ preventScroll: true });
  else if (c) {
    live.value = '';
    setTimeout(() => (live.value = m.value.duel.next(c[0].title, c[1].title)), 50);
  }
});
</script>

<template>
  <div
    class="pad-safe mx-auto grid h-dvh max-w-[1400px] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] gap-2.5 overflow-hidden md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,max-content)] md:content-start md:gap-4"
  >
    <header class="mx-auto flex w-full max-w-[620px] items-center gap-2 md:col-span-3 md:max-w-none">
      <button class="btn btn-ghost btn-sm" @click="router.push('/')">{{ m.common.settings }}</button>
      <div class="flex-1 text-center text-[13px] leading-[1.3]">
        <template v-if="cur">
          <h1 tabindex="-1" class="block font-sans text-[15px] leading-[1.3]">{{ st.final ? m.duel.final : day && m.day(day.n, dayLabel(day.date)) }}</h1>
          <span v-if="st.final">{{ m.duel.finalLeft(cur[0].day, st.maybes) }}</span>
          <span v-else>{{ m.duel.leftToday(st.left[cur[0].day], total) }}<template v-if="st.maybes"> · {{ m.plural.maybes(st.maybes) }}</template></span>
        </template>
        <template v-else
          ><h1 tabindex="-1" class="block font-sans text-[15px] leading-[1.3]">{{ m.duel.allSettled }}</h1><span>{{ m.duel.decided(duels) }}</span></template
        >
        <div class="mx-auto mt-1 h-1 max-w-md overflow-hidden rounded-sm bg-white/25" aria-hidden="true"><i class="block h-full bg-white transition-[width]" :style="{ width: `${progress}%` }" /></div>
      </div>
      <p class="sr-only" aria-live="polite">{{ live }}</p>
      <button class="btn btn-ghost btn-sm" @click="router.push('/plan')">{{ m.common.plan }}</button>
    </header>

    <template v-if="cur">
      <div class="flex min-h-0">
        <DuelCard :key="cur[0].id" :talk="cur[0]" :state="anim[cur[0].id] ?? ''" key-hint="←" keys="ArrowLeft 1" title-id="duel-a" @pick="choose(cur[0].id)" @no="notForMe(cur[0].id)" @info="info(cur[0])" />
      </div>
      <div class="mx-auto flex w-full max-w-[620px] items-center justify-center gap-1.5 md:w-36 md:flex-col md:justify-center md:gap-2.5">
        <button class="btn btn-ghost min-h-11 w-[42px] shrink-0 p-0 md:order-5 md:w-full md:text-sm" :disabled="!me.dec.length" :aria-label="m.duel.undoLast" :aria-keyshortcuts="shortcuts ? 'Backspace' : undefined" :title="m.duel.undoTitle" @click="undo">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4">
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
          </svg>
          <span class="hidden md:inline">{{ m.common.undo }}</span>
        </button>
        <button class="btn btn-ghost min-h-11 flex-1 px-1.5 text-[13px] md:order-2 md:w-full md:flex-none md:text-sm" :title="m.duel.neitherTitle" :aria-keyshortcuts="shortcuts ? 'N' : undefined" @click="choose(null)">{{ m.duel.neither }}</button>
        <div
          class="font-display grid size-[58px] shrink-0 place-items-center content-center rounded-full bg-white text-center text-lg leading-none font-bold text-[#14110f] shadow-[0_4px_14px_rgb(0_0_0/.25)] md:order-1 md:size-20 md:text-2xl"
          :title="m.duel.overlapTitle(om)"
        >
          <span aria-hidden="true">vs<small class="mt-0.5 block font-sans text-[10px] font-semibold text-[#5d5a66] md:text-xs">{{ m.duel.overlap(om) }}</small></span>
          <span class="sr-only">{{ m.duel.overlapTitle(om) }}</span>
        </div>
        <button
          v-if="!st.final"
          class="btn btn-ghost min-h-11 flex-1 bg-white/16 px-1.5 text-[13px] md:order-3 md:w-full md:flex-none md:text-sm"
          :title="m.duel.maybeTitle"
          :aria-keyshortcuts="shortcuts ? 'L' : undefined"
          @click="maybe"
        >
          {{ m.duel.maybe }}
        </button>
        <button class="btn btn-ghost min-h-11 flex-1 px-1.5 text-[13px] leading-tight md:order-4 md:w-full md:flex-none md:text-sm" :title="m.duel.bestTitle" :aria-keyshortcuts="shortcuts ? 'M' : undefined" @click="bestMatch">
          {{ m.duel.best }}
        </button>
        <p v-if="shortcuts" class="hidden text-center text-xs opacity-70 md:order-6 md:block" aria-hidden="true">{{ m.duel.keys }}</p>
      </div>
      <div class="flex min-h-0">
        <DuelCard :key="cur[1].id" :talk="cur[1]" :state="anim[cur[1].id] ?? ''" key-hint="→" keys="ArrowRight 2" title-id="duel-b" @pick="choose(cur[1].id)" @no="notForMe(cur[1].id)" @info="info(cur[1])" />
      </div>
    </template>
    <div v-else class="row-span-3 mx-auto grid w-full max-w-[420px] content-center gap-3.5 text-center md:col-span-3 md:row-span-1">
      <h2 id="duel-done" tabindex="-1" class="text-[34px]">{{ m.duel.doneTitle }}</h2>
      <p>{{ m.duel.doneText }}</p>
      <button class="btn btn-main" @click="router.push('/plan')">{{ m.common.seePlan }}</button>
      <button v-if="me.dec.length" class="btn btn-ghost" @click="undo">{{ m.duel.undoLast }}</button>
    </div>
  </div>
</template>
