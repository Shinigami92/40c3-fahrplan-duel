<script setup lang="ts">
import { computed } from 'vue';
import { dateTime, dayLabel, m } from '../i18n';
import { minsUntil, now, phase } from '../lib/clock';
import { overlap } from '../lib/engine';
import { addTalk, cat, during, friendPlans, friendSheet, plan, planned, st } from '../lib/model';
import type { Talk } from '../lib/types';
import { ms } from '../lib/util';
import MiniRow from './MiniRow.vue';
import Modal from './Modal.vue';

/** What a friend is in now and has next, to join them: read-only, with a way to add talks to your own plan. */
const f = computed(() => friendPlans.value.find((x) => x.id === friendSheet.value));
const close = () => (friendSheet.value = null);

const left = computed(() => f.value?.talks.filter((e) => ms(e.end) > now.value) ?? []);
const next = computed(() => left.value.find((e) => ms(e.start) > now.value));
const days = computed(() =>
  cat.value.days
    .map((d) => ({
      d,
      rows: left.value
        .filter((e) => e.day === d.n)
        .map((e) => ({ e, mine: planned.value.has(e.id), clash: plan.value[d.n].pick.find((x) => x.id !== e.id && overlap(x, e, st.value.buf)) })),
    }))
    .filter((x) => x.rows.length),
);
type Row = { e: Talk; mine: boolean; clash?: Talk };

function note({ e, mine, clash }: Row) {
  const t = m.value;
  const when = !during.value ? '' : phase(e) === 'live' ? t.now.endsIn(t.now.mins(minsUntil(e.end))) : e === next.value ? `${t.now.next}, ${t.now.startsIn(t.now.mins(minsUntil(e.start)))}` : '';
  return [when, mine ? t.friend.inYours : clash ? t.plan.flyOverlaps(clash.title) : t.friend.fits].filter(Boolean).join(' · ');
}
/** Closes the dialog too, so the toast with Undo can be reached. */
function add(e: Talk) {
  close();
  addTalk(e);
}
const actions = (r: Row) => (r.mine ? [] : [{ label: r.clash ? m.value.plan.swapIn : m.value.plan.addPlain, primary: true, run: () => add(r.e) }]);
</script>

<template>
  <Modal :open="!!f" :label="m.share.whosePlan(f?.name ?? '')" @close="close">
    <template v-if="f">
      <div class="border-line flex items-center gap-3 border-b px-[18px] py-3">
        <h2 class="min-w-0 flex-1 text-[22px] [overflow-wrap:anywhere]">{{ m.share.whosePlan(f.name) }}</h2>
        <button class="btn btn-alt btn-sm" @click="close">{{ m.common.close }}</button>
      </div>
      <div class="overflow-auto overscroll-contain px-[18px] pb-4">
        <p v-if="ms(f.added)" class="text-mute mt-3 text-xs">{{ m.friend.asOf(dateTime(f.added)) }}</p>
        <p v-if="!days.length" class="py-4 text-[15px]">{{ m.friend.nothingLeft }}</p>
        <section v-for="{ d, rows } in days" :key="d.n" class="mt-4">
          <h3 class="mb-1 text-lg">{{ m.day(d.n, dayLabel(d.date)) }}</h3>
          <ul>
            <MiniRow v-for="r in rows" :key="r.e.id" :talk="r.e" :note="note(r)" :actions="actions(r)" :friend="f.id">
              <button v-if="!r.mine && r.clash" class="btn btn-alt btn-sm px-3" :aria-label="m.plan.swapInAria(r.e.title)" @click="add(r.e)">{{ m.plan.swapIn }}</button>
              <button v-else-if="!r.mine" class="btn btn-pick btn-sm px-3" :aria-label="m.plan.addAria(r.e.title)" @click="add(r.e)">{{ m.plan.add }}</button>
            </MiniRow>
          </ul>
        </section>
      </div>
    </template>
  </Modal>
</template>
