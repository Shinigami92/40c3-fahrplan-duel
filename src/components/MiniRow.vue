<script setup lang="ts">
import { m } from '../i18n';
import { phase } from '../lib/clock';
import { match, openTalk, type SheetAction } from '../lib/model';
import type { Talk } from '../lib/types';
import { langTag } from '../lib/util';
import Friends from './Friends.vue';
import LangTag from './LangTag.vue';
import LiveBadge from './LiveBadge.vue';
import TimeRange from './TimeRange.vue';

/** A compact talk row with one main action, for the lists under each day. `friend`: whose plan it is in, so their badge is left out. */
defineProps<{ talk: Talk; note?: string; actions?: SheetAction[]; friend?: string }>();
</script>

<template>
  <li class="border-line grid grid-cols-[46px_minmax(0,1fr)_auto] items-center gap-x-3 border-t py-2 first:border-t-0" :class="{ 'text-mute grayscale [&_.text-ink]:text-mute': phase(talk) === 'past' }">
    <TimeRange :start="talk.start" :end="talk.end" />
    <button class="min-w-0 text-left" @click="openTalk(talk, actions)">
      <span class="block text-[15px] leading-snug font-semibold hyphens-auto [overflow-wrap:anywhere] hover:underline"
        ><span v-if="phase(talk) === 'past'" class="sr-only">{{ m.now.ended }}: </span><i class="mr-1.5 inline-block size-2.5 rounded-full align-[1px]" :style="{ background: talk.color }" /><span :lang="langTag(talk.language)">{{ talk.title }}</span
        ><template v-if="phase(talk) === 'live'">{{ ' ' }}<LiveBadge class="ml-1" /></template></span
      >
      <span class="text-mute block text-xs"
        >{{ match[talk.id] }}%<span class="sr-only">{{ ` ${m.match}` }}</span> · {{ talk.room }} · <LangTag :lang="talk.language" /><template v-if="talk.recorded === false">
          · <span class="text-live">{{ m.common.notRecordedShort }}</span></template
        ><template v-if="note"> · {{ note }}</template></span
      >
      <Friends :id="talk.id" :except="friend" />
    </button>
    <slot />
  </li>
</template>
