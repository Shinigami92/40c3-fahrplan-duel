<script setup lang="ts">
import { computed } from 'vue';
import { m } from '../i18n';
import { goingFriends } from '../lib/model';

const props = defineProps<{ id: string; except?: string }>();
const names = computed(() => goingFriends(props.id, props.except));
</script>

<template>
  <span v-if="names.length" class="bg-must/20 text-ink inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold" :title="m.common.inPlanOf(names.join(', '))">
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="size-3.5"><circle cx="9" cy="8" r="3.5" /><circle cx="17" cy="9" r="2.5" /><path d="M2 19c0-3.5 3-6 7-6s7 2.5 7 6v1H2zM16 13.5c3.2 0 6 1.8 6 5V20h-4.5v-1c0-2-.6-3.9-1.5-5.5z" /></svg>
    <span aria-hidden="true">{{ names.join(', ') }}</span><span class="sr-only">{{ m.common.inPlanOf(names.join(', ')) }}</span>
  </span>
</template>
