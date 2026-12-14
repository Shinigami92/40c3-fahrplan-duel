<script setup lang="ts" generic="T extends string | number">
defineProps<{ items: { v: T; label: string; n: number }[]; selected: (v: T) => boolean }>();
defineEmits<{ toggle: [T] }>();
</script>

<template>
  <div class="flex flex-wrap gap-2">
    <button v-for="it in items" :key="String(it.v)" class="chip" :aria-pressed="selected(it.v)" @click="$emit('toggle', it.v)">
      {{ it.label }} <span class="opacity-60">{{ it.n }}</span>
    </button>
  </div>
</template>
