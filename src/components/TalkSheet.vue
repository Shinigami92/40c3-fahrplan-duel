<script setup lang="ts">
import { computed } from 'vue';
import type { Person } from '../lib/types';
import { sheet } from '../lib/model';
import { dateLabel, hm, paragraphs } from '../lib/util';
import Face from './Face.vue';
import Friends from './Friends.vue';
import MatchLine from './MatchLine.vue';
import Modal from './Modal.vue';
import RecIcon from './RecIcon.vue';

const t = computed(() => sheet.value?.talk);
const people = computed((): Person[] => (t.value?.people?.length ? t.value.people : (t.value?.speakers.split(', ').filter(Boolean).map((name) => ({ name })) ?? [])));
const close = () => (sheet.value = null);
const run = (fn: () => void) => {
  close();
  fn();
};
</script>

<template>
  <Modal :open="!!sheet" :label="t?.title ?? 'Talk'" @close="close">
    <template v-if="t">
      <div class="flex justify-between gap-2.5 px-4 py-2.5 text-[13px] font-semibold text-[#14110f]" :style="{ background: t.color }">
        <span class="truncate">{{ t.track }}</span><span class="whitespace-nowrap">Day {{ t.day }} · {{ dateLabel(t.start) }}</span>
      </div>
      <div class="overflow-auto overscroll-contain px-[18px] py-4">
        <div class="text-mute flex flex-wrap gap-x-3 gap-y-1 text-sm">
          <b class="text-ink">{{ hm(t.start) }}–{{ hm(t.end) }}</b><span>{{ t.room }}</span><span>{{ t.language }}</span><span>{{ t.duration }} min</span>
        </div>
        <h2 class="mt-1 mb-2 text-[26px] [overflow-wrap:anywhere]">{{ t.title }}</h2>
        <MatchLine :talk="t" />
        <p v-if="t.recorded != null" class="my-2 flex items-center gap-1.5 text-sm" :class="{ 'text-live': !t.recorded }">
          <RecIcon :off="!t.recorded" />{{ t.recorded ? 'Recorded: you can watch it later on media.ccc.de' : 'Not recorded: live only' }}
        </p>
        <p class="my-2"><Friends :id="t.id" /></p>
        <p v-for="(p, i) in paragraphs(t.abstract)" :key="'a' + i" class="mb-2.5 whitespace-pre-line [overflow-wrap:anywhere]">{{ p }}</p>
        <p v-for="(p, i) in paragraphs(t.description)" :key="'d' + i" class="text-mute mb-2.5 text-[15px] whitespace-pre-line [overflow-wrap:anywhere]">{{ p }}</p>
        <div v-for="p in people" :key="p.name" class="border-line grid grid-cols-[56px_minmax(0,1fr)] gap-3 border-t py-3">
          <Face :person="p" big />
          <div>
            <b class="mb-0.5 block">{{ p.name }}</b>
            <p v-for="(b, i) in paragraphs(p.bio ?? '')" :key="i" class="text-mute mb-1.5 text-sm whitespace-pre-line">{{ b }}</p>
          </div>
        </div>
        <a class="text-like inline-flex min-h-11 items-center text-sm font-semibold" :href="t.url" target="_blank" rel="noopener">Open in the {{ t.hubOnly ? 'hub' : 'Fahrplan' }} ↗</a>
      </div>
      <div class="border-line flex gap-2 border-t px-3 py-2.5">
        <button class="btn btn-alt flex-1 px-2.5" @click="close">{{ sheet?.actions.length ? 'Back' : 'Close' }}</button>
        <button v-for="a in sheet?.actions" :key="a.label" class="btn flex-1 px-2.5" :class="a.primary ? 'btn-pick' : 'btn-alt'" @click="run(a.run)">{{ a.label }}</button>
      </div>
    </template>
  </Modal>
</template>
