<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import DuelCard from '../components/DuelCard.vue';
import { overlapMin } from '../lib/engine';
import { cat, match, openTalk, sheet, shareDialog, st, toast } from '../lib/model';
import { me } from '../lib/store';
import type { Decision, Talk } from '../lib/types';
import { pl, sum } from '../lib/util';

const router = useRouter();
const anim = ref<Record<string, 'won' | 'lost'>>({});
let busy = false;

const cur = computed(() => st.value.next);
const total = computed(() => sum(st.value.left));
const duels = computed(() => me.dec.filter((d) => 'a' in d).length);
const progress = computed(() => (duels.value + total.value ? (duels.value / (duels.value + total.value)) * 100 : 100));
const day = computed(() => (cur.value ? cat.value.days.find((d) => d.n === cur.value![0].day) : undefined));
const om = computed(() => (cur.value ? overlapMin(cur.value[0], cur.value[1]) : 0));

function commit(d: Decision, marks: Record<string, 'won' | 'lost'>) {
  if (!cur.value || busy) return;
  busy = true;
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
  me.dec.pop();
  toast('Took back the last decision');
}
const info = (e: Talk) =>
  openTalk(e, [
    { label: 'Not for me', run: () => notForMe(e.id) },
    { label: 'This one', primary: true, run: () => choose(e.id) },
  ]);

function onKey(ev: KeyboardEvent) {
  if (sheet.value || shareDialog.open || (ev.target as HTMLElement).closest('input,select,textarea') || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const k = ev.key;
  const c = cur.value;
  if (k === 'Backspace') undo();
  else if (!c) return;
  else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === '1') choose(c[0].id);
  else if (k === 'ArrowRight' || k === 'ArrowDown' || k === '2') choose(c[1].id);
  else if (k === 'n') choose(null);
  else if (k === 'm') bestMatch();
  else if (k === 'l') maybe();
  else return;
  ev.preventDefault();
}
onMounted(() => addEventListener('keydown', onKey));
onBeforeUnmount(() => removeEventListener('keydown', onKey));
watch(cur, () => window.scrollTo(0, 0));
</script>

<template>
  <div
    class="pad-safe mx-auto grid h-dvh max-w-[1400px] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] gap-2.5 overflow-hidden md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,max-content)] md:content-start md:gap-4"
  >
    <header class="mx-auto flex w-full max-w-[620px] items-center gap-2 md:col-span-3 md:max-w-none">
      <button class="btn btn-ghost btn-sm" @click="router.push('/')">Settings</button>
      <div class="flex-1 text-center text-[13px] leading-[1.3]" aria-live="polite">
        <template v-if="cur">
          <b class="block text-[15px]">{{ st.final ? 'Final decisions' : `Day ${day?.n} · ${day?.label}` }}</b>
          <span v-if="st.final">Day {{ day?.n }} · {{ pl(st.maybes, 'maybe') }} left</span>
          <span v-else>{{ pl(st.left[cur[0].day], 'clash') }} left today · {{ total }} total<template v-if="st.maybes"> · {{ pl(st.maybes, 'maybe') }}</template></span>
        </template>
        <template v-else
          ><b class="block text-[15px]">All clashes settled</b><span>{{ pl(duels, 'duel') }} decided</span></template
        >
        <div class="mx-auto mt-1 h-1 max-w-md overflow-hidden rounded-sm bg-white/25"><i class="block h-full bg-white transition-[width]" :style="{ width: `${progress}%` }" /></div>
      </div>
      <button class="btn btn-ghost btn-sm" @click="router.push('/plan')">Plan</button>
    </header>

    <template v-if="cur">
      <div class="flex min-h-0">
        <DuelCard :key="cur[0].id" :talk="cur[0]" :state="anim[cur[0].id] ?? ''" key-hint="←" @pick="choose(cur[0].id)" @no="notForMe(cur[0].id)" @info="info(cur[0])" />
      </div>
      <div class="mx-auto flex w-full max-w-[620px] items-center justify-center gap-1.5 md:w-36 md:flex-col md:justify-center md:gap-2.5">
        <button class="btn btn-ghost min-h-11 w-[42px] shrink-0 p-0 md:order-5 md:w-full" :disabled="!me.dec.length" aria-label="Undo last decision" title="Undo (Backspace)" @click="undo">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4">
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
          </svg>
          <span class="hidden md:inline">Undo</span>
        </button>
        <button class="btn btn-ghost min-h-11 flex-1 px-1.5 text-[13px] md:order-2 md:w-full md:flex-none md:text-sm" title="Neither (N)" @click="choose(null)">Neither</button>
        <div
          class="font-display grid size-[58px] shrink-0 place-items-center content-center rounded-full bg-white text-center text-lg leading-none font-bold text-[#14110f] shadow-[0_4px_14px_rgb(0_0_0/.25)] md:order-1 md:size-20 md:text-2xl"
          :title="om > 0 ? `They overlap by ${om} minutes` : 'Closer together than your break between talks'"
        >
          vs<small class="mt-0.5 block font-sans text-[10px] font-semibold text-[#5d5a66] md:text-xs">{{ om > 0 ? `${om} min` : 'no break' }}</small>
        </div>
        <button
          v-if="!st.final"
          class="btn btn-ghost min-h-11 flex-1 bg-white/16 px-1.5 text-[13px] md:order-3 md:w-full md:flex-none md:text-sm"
          title="Maybe: decide later (L)"
          @click="maybe"
        >
          Maybe
        </button>
        <button class="btn btn-ghost min-h-11 flex-1 px-1.5 text-[13px] leading-tight md:order-4 md:w-full md:flex-none md:text-sm" title="Pick the better match for me (M)" @click="bestMatch">
          Best match
        </button>
        <p class="hidden text-center text-xs opacity-70 md:order-6 md:block">Keys: ← → pick · N neither · L maybe · M best · ⌫ undo</p>
      </div>
      <div class="flex min-h-0">
        <DuelCard :key="cur[1].id" :talk="cur[1]" :state="anim[cur[1].id] ?? ''" key-hint="→" @pick="choose(cur[1].id)" @no="notForMe(cur[1].id)" @info="info(cur[1])" />
      </div>
    </template>
    <div v-else class="row-span-3 mx-auto grid w-full max-w-[420px] content-center gap-3.5 text-center md:col-span-3 md:row-span-1">
      <h2 class="text-[34px]">No clashes left</h2>
      <p>Everything still in the running fits together. Time to see your days.</p>
      <button class="btn btn-main" @click="router.push('/plan')">See my plan</button>
      <button v-if="me.dec.length" class="btn btn-ghost" @click="undo">Undo last decision</button>
    </div>
  </div>
</template>
