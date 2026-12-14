<script setup lang="ts">
import { computed } from 'vue';
import { m } from '../i18n';
import type { Talk } from '../lib/types';
import { hm, lang2 } from '../lib/util';
import Face from './Face.vue';
import Friends from './Friends.vue';
import MatchLine from './MatchLine.vue';
import RecIcon from './RecIcon.vue';

const props = defineProps<{ talk: Talk; state?: 'won' | 'lost' | ''; keyHint: string }>();
defineEmits<{ pick: []; no: []; info: [] }>();
const people = computed(() => (props.talk.people?.length ? props.talk.people : props.talk.speakers.split(', ').filter(Boolean).map((name) => ({ name }))));
</script>

<template>
  <article
    class="bg-card text-ink mx-auto flex h-full min-h-0 w-full max-w-[620px] flex-col overflow-hidden rounded-[20px] shadow-[0_10px_30px_rgb(0_0_0/.25)] transition duration-200"
    :class="{ 'scale-[1.02]': state === 'won', 'translate-x-[-30px] opacity-0': state === 'lost' }"
  >
    <div class="flex justify-between gap-2.5 px-4 py-2 text-[13px] font-semibold text-[#14110f]" :style="{ background: talk.color }">
      <span class="truncate">{{ talk.track }}</span>
      <span class="flex items-center gap-1 whitespace-nowrap"
        >{{ hm(talk.start) }}–{{ hm(talk.end) }} · {{ talk.room }} · {{ lang2(talk.language) }}
        <span v-if="talk.recorded != null" :title="talk.recorded ? m.common.recorded : m.common.notRecorded"><RecIcon :off="!talk.recorded" /></span>
      </span>
    </div>
    <div
      role="button"
      tabindex="0"
      :aria-label="m.duel.readMore(talk.title)"
      class="relative min-h-0 flex-1 overflow-hidden px-4 pt-3 after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-9 after:bg-linear-to-b after:from-transparent after:to-(--color-card) md:overflow-y-auto md:after:hidden"
      @click="$emit('info')"
      @keydown.enter.prevent="$emit('info')"
      @keydown.space.prevent="$emit('info')"
    >
      <h2 class="mb-1 line-clamp-3 text-[clamp(19px,5.4vw,24px)] tracking-[-.01em] [overflow-wrap:anywhere] md:line-clamp-none md:text-[26px]">{{ talk.title }}</h2>
      <div v-if="people.length" class="mb-1 flex items-center gap-2">
        <span class="flex shrink-0"><Face v-for="p in people.slice(0, 3)" :key="p.name" :person="p" /></span>
        <p class="flex-1 truncate text-sm font-medium">{{ talk.speakers }}</p>
      </div>
      <MatchLine :talk="talk" />
      <p class="my-1"><Friends :id="talk.id" /></p>
      <p class="text-[15px] max-[700px]:text-sm md:pb-4">{{ talk.abstract }}</p>
    </div>
    <div class="flex gap-2 px-3 pt-2.5 pb-3">
      <button class="btn btn-alt min-h-11" @click="$emit('no')">{{ m.common.notForMe }}</button>
      <button class="btn btn-pick min-h-11 flex-1" @click="$emit('pick')">{{ m.common.thisOne }} <kbd class="hidden rounded border border-current/40 px-1.5 text-xs font-medium opacity-70 lg:inline">{{ keyHint }}</kbd></button>
    </div>
  </article>
</template>
