<script setup lang="ts">
import { m } from '../i18n';
import { match, openTalk, type SheetAction } from '../lib/model';
import type { Talk } from '../lib/types';
import { langTag } from '../lib/util';
import Friends from './Friends.vue';
import LangTag from './LangTag.vue';
import TimeRange from './TimeRange.vue';

/** A compact talk row with one main action, for the lists under each day. */
defineProps<{ talk: Talk; note?: string; actions?: SheetAction[] }>();
</script>

<template>
  <li class="border-line grid grid-cols-[46px_minmax(0,1fr)_auto] items-center gap-x-3 border-t py-2 first:border-t-0">
    <TimeRange :start="talk.start" :end="talk.end" />
    <button class="min-w-0 text-left" @click="openTalk(talk, actions)">
      <span class="block text-[15px] leading-snug font-semibold hyphens-auto [overflow-wrap:anywhere] hover:underline"
        ><i class="mr-1.5 inline-block size-2.5 rounded-full align-[1px]" :style="{ background: talk.color }" /><span :lang="langTag(talk.language)">{{ talk.title }}</span></span
      >
      <span class="text-mute block text-xs"
        >{{ match[talk.id] }}%<span class="sr-only">{{ ` ${m.match}` }}</span> · {{ talk.room }} · <LangTag :lang="talk.language" /><template v-if="talk.recorded === false">
          · <span class="text-live">{{ m.common.notRecordedShort }}</span></template
        ><template v-if="note"> · {{ note }}</template></span
      >
      <Friends :id="talk.id" />
    </button>
    <slot />
  </li>
</template>
