<script setup lang="ts">
/** Dashed = optional, like a tentative calendar event: plus to keep, check when kept. */
defineProps<{ on: boolean }>();
</script>

<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" class="size-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="9" stroke-dasharray="3.2 2.45" :fill="on ? 'var(--color-must)' : 'none'" />
    <path v-if="on" d="m8.2 12.3 2.6 2.6 5-5.2" stroke="#14110f" />
    <path v-else d="M12 8.2v7.6M8.2 12h7.6" />
  </svg>
</template>
