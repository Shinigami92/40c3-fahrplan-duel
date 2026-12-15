<script setup lang="ts">
import { computed } from 'vue';
import type { Person } from '../lib/types';
import { dayLabel, m } from '../i18n';
import { minsUntil, phase } from '../lib/clock';
import { planned, sheet, toggleOpt } from '../lib/model';
import { me } from '../lib/store';
import { hm, langTag, paragraphs } from '../lib/util';
import Face from './Face.vue';
import LiveBadge from './LiveBadge.vue';
import FlyIcon from './FlyIcon.vue';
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
        <span class="truncate">{{ t.track }}</span><span class="whitespace-nowrap">{{ m.day(t.day, dayLabel(t.start)) }}</span>
      </div>
      <div class="overflow-auto overscroll-contain px-[18px] py-4">
        <div class="text-mute flex flex-wrap gap-x-3 gap-y-1 text-sm">
          <b class="text-ink">{{ hm(t.start) }}<span aria-hidden="true">–</span><span class="sr-only">{{ ` ${m.common.to} ` }}</span>{{ hm(t.end) }}</b><span>{{ t.room }}</span><span>{{ m.langName[t.language] ?? t.language }}</span><span>{{ m.minutes(t.duration) }}</span>
        </div>
        <h2 class="mt-1 mb-2 text-[26px] hyphens-auto [overflow-wrap:anywhere]" :lang="langTag(t.language)">{{ t.title }}</h2>
        <p v-if="phase(t) === 'live'" class="text-like mb-1 flex items-center gap-2 text-sm font-semibold"><LiveBadge /><span><span class="sr-only">{{ ', ' }}</span>{{ m.now.endsIn(m.now.mins(minsUntil(t.end))) }}</span></p>
        <p v-else-if="phase(t) === 'past'" class="text-mute mb-1 text-sm font-semibold">{{ m.now.ended }}</p>
        <MatchLine :talk="t" />
        <p v-if="t.recorded != null" class="my-2 flex items-center gap-1.5 text-sm" :class="{ 'text-live': !t.recorded }">
          <RecIcon :off="!t.recorded" />{{ t.recorded ? m.sheet.recorded : m.sheet.notRecorded }}
        </p>
        <div class="my-2"><Friends :id="t.id" /></div>
        <button
          v-if="!planned.has(t.id)"
          class="text-like mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold"
          :aria-pressed="me.opt.includes(t.id)"
          @click="toggleOpt(t)"
        >
          <FlyIcon :on="me.opt.includes(t.id)" />
          {{ m.plan.flyKeep }}
        </button>
        <p v-for="(p, i) in paragraphs(t.abstract)" :key="'a' + i" class="mb-2.5 whitespace-pre-line hyphens-auto [overflow-wrap:anywhere]" :lang="langTag(t.language)">{{ p }}</p>
        <p v-for="(p, i) in paragraphs(t.description)" :key="'d' + i" class="text-mute mb-2.5 text-[15px] whitespace-pre-line hyphens-auto [overflow-wrap:anywhere]" :lang="langTag(t.language)">{{ p }}</p>
        <div v-for="p in people" :key="p.name" class="border-line grid grid-cols-[56px_minmax(0,1fr)] gap-3 border-t py-3">
          <Face :person="p" big />
          <div>
            <b class="mb-0.5 block">{{ p.name }}</b>
            <p v-for="(b, i) in paragraphs(p.bio ?? '')" :key="i" class="text-mute mb-1.5 text-sm whitespace-pre-line">{{ b }}</p>
          </div>
        </div>
        <a class="text-like inline-flex min-h-11 items-center text-sm font-semibold" :href="t.url" target="_blank" rel="noopener">{{ t.hubOnly ? m.sheet.openHub : m.sheet.openFahrplan }}</a>
      </div>
      <div class="border-line flex gap-2 border-t px-3 py-2.5">
        <button class="btn btn-alt flex-1 px-2.5" @click="close">{{ sheet?.actions.length ? m.common.back : m.common.close }}</button>
        <button v-for="a in sheet?.actions" :key="a.label" class="btn flex-1 px-2.5" :class="a.primary ? 'btn-pick' : 'btn-alt'" @click="run(a.run)">{{ a.label }}</button>
      </div>
    </template>
  </Modal>
</template>
