<script setup lang="ts">
import { computed } from 'vue';
import FlyIcon from './FlyIcon.vue';
import { m } from '../i18n';
import { me } from '../lib/store';
import type { Talk } from '../lib/types';
import { langTag } from '../lib/util';

/** Star button: keep a talk as an "on the fly" option. */
const props = defineProps<{ talk: Talk }>();
defineEmits<{ toggle: [] }>();
const on = computed(() => me.opt.includes(props.talk.id));
</script>

<template>
  <button class="btn btn-alt btn-sm w-10 shrink-0 px-0" :aria-pressed="on" :title="on ? m.plan.flyRemove : m.plan.flyTitle" @click="$emit('toggle')">
    <FlyIcon :on="on" />
    <span class="sr-only">{{ m.plan.fly }}: <span :lang="langTag(talk.language)">{{ talk.title }}</span></span>
  </button>
</template>
