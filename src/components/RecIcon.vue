<script setup lang="ts">
defineProps<{ off?: boolean }>();
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="inline size-[1.1em] shrink-0">
    <rect x="2" y="6" width="14" height="12" rx="2" />
    <path d="m16 10 6-3v10l-6-3" />
    <path v-if="off" d="M2 3l20 18" />
  </svg>
</template>
