<script setup lang="ts">
import { computed } from 'vue';
import { locale, m, toggleLocale } from '../i18n';
import { openShare } from '../lib/model';
import { friends } from '../lib/store';
import { asset } from '../lib/util';

const other = computed(() => (locale.value === 'de' ? 'en' : 'de'));
</script>

<template>
  <nav class="flex items-center gap-2">
    <RouterLink to="/" class="font-display mr-auto flex min-h-11 items-center gap-2 text-lg font-bold">
      <img :src="asset('favicon.svg')" alt="" class="size-8" />
      <span class="whitespace-nowrap max-[430px]:sr-only">40C3 Duel</span>
    </RouterLink>
    <slot />
    <!-- names the other language in that language, so it is read in the right voice -->
    <button class="btn btn-ghost btn-sm w-11 px-0" :lang="other" :title="m.switchLang.label" @click="toggleLocale">
      {{ m.switchLang.short }}<span class="sr-only">: {{ m.switchLang.label }}</span>
    </button>
    <button class="btn btn-ghost btn-sm whitespace-nowrap" @click="openShare()">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4">
        <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
        <path d="m16 6-4-4-4 4" />
        <path d="M12 2v13" />
      </svg>
      <span>{{ m.nav.share }}<span class="max-sm:sr-only">&nbsp;{{ m.nav.andImport }}</span></span
      ><span v-if="friends.length" class="opacity-70"
        ><span aria-hidden="true">· {{ friends.length }}</span><span class="sr-only">, {{ m.plural.friends(friends.length) }}</span></span
      >
    </button>
  </nav>
</template>
