<script setup lang="ts">
import { m } from '../i18n';

const props = withDefaults(defineProps<{ modelValue: number; min?: number; max?: number; label: string }>(), { min: 1, max: 12 });
const emit = defineEmits<{ 'update:modelValue': [number] }>();
const step = (d: number) => emit('update:modelValue', Math.min(props.max, Math.max(props.min, props.modelValue + d)));
</script>

<template>
  <span role="group" :aria-label="label" class="bg-soft text-ink inline-flex items-center rounded-full">
    <button class="size-11 text-[22px] font-semibold disabled:opacity-40" :disabled="modelValue <= min" :aria-label="m.common.fewer(label)" @click="step(-1)">−</button>
    <!-- <output> is a polite live region: the new number is announced after each press -->
    <output class="min-w-[2ch] text-center text-lg font-bold" :aria-label="label">{{ modelValue }}</output>
    <button class="size-11 text-[22px] font-semibold disabled:opacity-40" :disabled="modelValue >= max" :aria-label="m.common.more(label)" @click="step(1)">+</button>
  </span>
</template>
