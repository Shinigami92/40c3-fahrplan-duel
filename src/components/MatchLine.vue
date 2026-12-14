<script setup lang="ts">
import { computed } from 'vue';
import { m } from '../i18n';
import { match, why, whyKeys } from '../lib/model';
import type { Talk } from '../lib/types';

const props = defineProps<{ talk: Talk }>();
const pct = computed(() => match.value[props.talk.id]);
const r = computed(() => why(props.talk));
const liveNote = computed(() => props.talk.recorded === false && !whyKeys(props.talk).some(([, k]) => k === 'notRecorded'));
</script>

<template>
  <p class="text-mute text-[13px] leading-snug">
    <b class="font-display text-[15px]" :class="pct >= 65 ? 'text-like' : pct <= 35 ? 'text-nope' : 'text-ink'">{{ pct }}%</b> {{ m.match }}<template v-for="x in r" :key="x"> · {{ x }}</template
    ><template v-if="liveNote"> · <span class="text-live">{{ m.factor.notRecorded }}</span></template>
  </p>
</template>
