<script setup lang="ts">
import { m } from '../i18n';
import { hm } from '../lib/util';

/** Start above end, as on a timetable; read as "11:35 to 12:15". */
defineProps<{ start: string; end: string; big?: boolean }>();
</script>

<template>
  <span class="font-display leading-tight font-bold" :class="big ? 'text-[17px]' : 'text-[15px]'"
    >{{ hm(start) }}<span class="sr-only">{{ ` ${m.common.to} ` }}</span
    ><small class="text-mute block font-sans font-medium" :class="big ? 'text-[13px]' : 'text-xs'">{{ hm(end) }}</small></span
  >
</template>
