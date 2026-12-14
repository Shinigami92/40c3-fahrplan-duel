<script setup lang="ts">
import { computed } from 'vue';
import { encode } from 'uqr';

/** Black on white whatever the colour scheme, with the quiet zone scanners need. */
const props = defineProps<{ text: string; label: string }>();
const qr = computed(() => encode(props.text, { ecc: 'M', border: 2 }));
const path = computed(() => {
  let d = '';
  qr.value.data.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x} ${y}h1v1h-1z`)));
  return d;
});
</script>

<template>
  <svg role="img" :aria-label="label" :viewBox="`0 0 ${qr.size} ${qr.size}`" shape-rendering="crispEdges" class="rounded-lg bg-white">
    <path :d="path" fill="#000" />
  </svg>
</template>
