<script setup lang="ts" generic="T extends string | number">
import { m } from '../i18n';

defineProps<{ label: string; items: { v: T; label: string; n: number }[]; selected: (v: T) => boolean }>();
defineEmits<{ toggle: [T] }>();
</script>

<template>
  <div role="group" :aria-label="label" class="flex flex-wrap gap-2">
    <button v-for="it in items" :key="String(it.v)" class="chip" :aria-pressed="selected(it.v)" @click="$emit('toggle', it.v)">
      {{ it.label }} <span class="opacity-75" aria-hidden="true">{{ it.n }}</span><span class="sr-only">({{ m.plural.talks(it.n) }})</span>
    </button>
  </div>
</template>
