<script setup lang="ts">
import { m } from '../i18n';
</script>

<template>
  <span class="bg-like text-on-like inline-flex items-center gap-1 rounded-full px-2 py-px align-[2px] text-[11px] font-bold whitespace-nowrap"
    ><i class="size-1.5 rounded-full bg-current motion-safe:animate-pulse" aria-hidden="true" />{{ m.now.live }}</span
  >
</template>
