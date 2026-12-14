<script setup lang="ts">
import type { Person } from '../lib/types';
import { hash, initials } from '../lib/util';

defineProps<{ person: Person; big?: boolean }>();
</script>

<template>
  <img
    v-if="person.avatar"
    :src="person.avatar"
    alt=""
    class="shrink-0 rounded-full object-cover"
    :class="big ? 'size-14' : 'border-card -ml-2 size-7 border-2 first:ml-0'"
  />
  <span
    v-else
    aria-hidden="true"
    class="grid shrink-0 place-items-center rounded-full font-bold text-[#14110f]"
    :class="big ? 'size-14 text-lg' : 'border-card -ml-2 size-7 border-2 text-[11px] first:ml-0'"
    :style="{ background: `hsl(${hash(person.name) % 360} 55% 82%)` }"
    >{{ initials(person.name) }}</span
  >
</template>
