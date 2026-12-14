<script setup lang="ts">
import { m } from '../i18n';
import { match, openTalk, type SheetAction } from '../lib/model';
import type { Talk } from '../lib/types';
import { hm, lang2 } from '../lib/util';
import Friends from './Friends.vue';

/** A compact talk row with one main action, for the lists under each day. */
defineProps<{ talk: Talk; note?: string; actions?: SheetAction[] }>();
</script>

<template>
  <li class="border-line grid grid-cols-[46px_minmax(0,1fr)_auto] items-center gap-x-3 border-t py-2 first:border-t-0">
    <span class="font-display text-[15px] leading-tight font-bold"
      >{{ hm(talk.start) }}<small class="text-mute block font-sans text-xs font-medium">{{ hm(talk.end) }}</small></span
    >
    <button class="min-w-0 text-left" @click="openTalk(talk, actions)">
      <span class="block text-[15px] leading-snug font-semibold [overflow-wrap:anywhere] hover:underline"
        ><i class="mr-1.5 inline-block size-2.5 rounded-full align-[1px]" :style="{ background: talk.color }" />{{ talk.title }}</span
      >
      <span class="text-mute block text-xs"
        >{{ match[talk.id] }}% · {{ talk.room }} · {{ lang2(talk.language) }}<template v-if="talk.recorded === false"> · <span class="text-live">{{ m.common.notRecordedShort }}</span></template
        ><template v-if="note"> · {{ note }}</template></span
      >
      <Friends :id="talk.id" />
    </button>
    <slot />
  </li>
</template>
