<script setup lang="ts">
import { computed } from 'vue';
import { m } from '../i18n';
import { phase } from '../lib/clock';
import { shortcuts } from '../lib/prefs';
import type { Talk } from '../lib/types';
import { hm, langTag } from '../lib/util';
import Face from './Face.vue';
import Friends from './Friends.vue';
import LangTag from './LangTag.vue';
import LiveBadge from './LiveBadge.vue';
import MatchLine from './MatchLine.vue';
import RecIcon from './RecIcon.vue';

const props = defineProps<{ talk: Talk; state?: 'won' | 'lost' | ''; keyHint: string; keys: string; titleId: string }>();
defineEmits<{ pick: []; no: []; info: [] }>();
const people = computed(() => (props.talk.people?.length ? props.talk.people : props.talk.speakers.split(', ').filter(Boolean).map((name) => ({ name }))));
const lang = computed(() => langTag(props.talk.language));
</script>

<template>
  <article
    :aria-labelledby="titleId"
    class="bg-card text-ink mx-auto flex h-full min-h-0 w-full max-w-[620px] flex-col overflow-hidden rounded-[20px] shadow-[0_10px_30px_rgb(0_0_0/.25)] transition duration-200"
    :class="{ 'scale-[1.02]': state === 'won', 'translate-x-[-30px] opacity-0': state === 'lost' }"
  >
    <!-- the whole text area opens the details for pointer users; keyboard and screen readers use the title button -->
    <div
      class="relative min-h-0 flex-1 cursor-pointer overflow-hidden px-4 pt-3 after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-9 after:bg-linear-to-b after:from-transparent after:to-(--color-card) md:overflow-y-auto md:after:hidden"
      @click="$emit('info')"
    >
      <h2 class="mb-1 text-[clamp(19px,5.4vw,24px)] tracking-[-.01em] md:text-[26px]">
        <button :id="titleId" class="block w-full text-left" :lang="lang" @click.stop="$emit('info')">
          <span class="line-clamp-3 hyphens-auto [overflow-wrap:anywhere] md:line-clamp-none">{{ talk.title }}</span>
        </button>
      </h2>
      <p v-if="phase(talk) === 'live'" class="mb-1"><LiveBadge /></p>
      <div v-if="people.length" class="mb-1 flex items-center gap-2">
        <span class="flex shrink-0"><Face v-for="p in people.slice(0, 3)" :key="p.name" :person="p" /></span>
        <p class="flex-1 truncate text-sm font-medium">{{ talk.speakers }}</p>
      </div>
      <MatchLine :talk="talk" />
      <div class="my-1"><Friends :id="talk.id" /></div>
      <p class="text-[15px] max-[700px]:text-sm md:pb-4" :lang="lang">{{ talk.abstract }}</p>
    </div>
    <!-- comes after the text in the DOM so screen readers hear the title first; shown on top -->
    <p class="order-first flex justify-between gap-2.5 px-4 py-2 text-[13px] font-semibold text-[#14110f]" :style="{ background: talk.color }">
      <span class="truncate">{{ talk.track }}</span>
      <span class="flex items-center gap-1 whitespace-nowrap"
        ><span>{{ hm(talk.start) }}<span aria-hidden="true">–</span><span class="sr-only">{{ ` ${m.common.to} ` }}</span>{{ hm(talk.end) }} · {{ talk.room }} · <LangTag :lang="talk.language" /></span>
        <span v-if="talk.recorded != null" :title="talk.recorded ? m.common.recorded : m.common.notRecorded"
          ><RecIcon :off="!talk.recorded" /><span class="sr-only">, {{ talk.recorded ? m.common.recorded : m.common.notRecorded }}</span></span
        >
      </span>
    </p>
    <div class="flex gap-2 px-3 pt-2.5 pb-3">
      <button class="btn btn-alt min-h-11" @click="$emit('no')">
        {{ m.common.notForMe }}<span class="sr-only">: <span :lang="lang">{{ talk.title }}</span></span>
      </button>
      <button class="btn btn-pick min-h-11 flex-1" :aria-keyshortcuts="shortcuts ? keys : undefined" @click="$emit('pick')">
        {{ m.common.thisOne }}<span class="sr-only">: <span :lang="lang">{{ talk.title }}</span></span>
        <kbd v-if="shortcuts" aria-hidden="true" class="hidden rounded border border-current/40 px-1.5 text-xs font-medium opacity-70 lg:inline">{{ keyHint }}</kbd>
      </button>
    </div>
  </article>
</template>
