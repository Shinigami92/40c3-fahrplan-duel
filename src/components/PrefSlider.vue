<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ id: string; label: string; modelValue: number; ends: string[]; words: string[]; hint?: string; count?: number; countText?: string }>();
/** The talk count is a description, not part of the name: in the name it would sound like the slider's value. */
const describedBy = computed(() => [props.countText && `${props.id}-count`, props.hint && `${props.id}-hint`].filter(Boolean).join(' ') || undefined);
const emit = defineEmits<{ 'update:modelValue': [number] }>();
const onInput = (ev: Event) => emit('update:modelValue', +(ev.target as HTMLInputElement).value);
</script>

<template>
  <div class="border-line grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2.5 border-t pt-2.5 pb-1 first:border-t-0">
    <label :for="id" class="text-[15px] font-semibold"
      >{{ label }}<span v-if="count !== undefined" class="text-mute font-normal" aria-hidden="true">{{ ` · ${count}` }}</span></label
    >
    <span class="text-[13px] font-semibold" :class="modelValue > 0 ? 'text-like' : modelValue < 0 ? 'text-nope' : 'text-mute'" aria-hidden="true">{{ words[modelValue + 2] }}</span>
    <input
      :id="id"
      type="range"
      min="-2"
      max="2"
      step="1"
      :value="modelValue"
      :aria-valuetext="words[modelValue + 2]"
      :aria-describedby="describedBy"
      class="col-span-full m-0 h-9 w-full"
      @input="onInput"
    />
    <div class="text-mute col-span-full -mt-1 grid grid-cols-3 text-xs" aria-hidden="true">
      <span>{{ ends[0] }}</span><span class="text-center">{{ ends[1] }}</span><span class="text-end">{{ ends[2] }}</span>
    </div>
    <span v-if="countText" :id="`${id}-count`" class="sr-only">{{ countText }}</span>
    <span v-if="hint" :id="`${id}-hint`" class="text-mute col-span-full text-xs">{{ hint }}</span>
  </div>
</template>
