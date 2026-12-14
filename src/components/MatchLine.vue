<script setup lang="ts">
import { computed } from 'vue';
import { match, why } from '../lib/model';
import type { Talk } from '../lib/types';

const props = defineProps<{ talk: Talk }>();
const m = computed(() => match.value[props.talk.id]);
const r = computed(() => why(props.talk));
</script>

<template>
  <p class="text-mute text-[13px] leading-snug">
    <b class="font-display text-[15px]" :class="m >= 65 ? 'text-like' : m <= 35 ? 'text-nope' : 'text-ink'">{{ m }}%</b> match<template v-for="x in r" :key="x"> · {{ x }}</template
    ><template v-if="talk.recorded === false && !r.some((x) => x.includes('not recorded'))"> · <span class="text-live">not recorded</span></template>
  </p>
</template>
