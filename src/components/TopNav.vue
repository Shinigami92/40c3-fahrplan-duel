<script setup lang="ts">
import { m, toggleLocale } from '../i18n';
import { openShare } from '../lib/model';
import { friends } from '../lib/store';
import { asset } from '../lib/util';
</script>

<template>
  <nav class="flex items-center gap-2">
    <RouterLink to="/" class="font-display mr-auto flex min-h-11 items-center gap-2 text-lg font-bold">
      <img :src="asset('favicon.svg')" alt="" class="size-8" />
      <span class="whitespace-nowrap">40C3 Duel</span>
    </RouterLink>
    <slot />
    <button class="btn btn-ghost btn-sm w-11 px-0" :aria-label="m.switchLang.label" :title="m.switchLang.label" @click="toggleLocale">{{ m.switchLang.short }}</button>
    <button class="btn btn-ghost btn-sm" :aria-label="m.nav.shareImport" @click="openShare()">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="size-4">
        <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
        <path d="m16 6-4-4-4 4" />
        <path d="M12 2v13" />
      </svg>
      <span class="sm:hidden">{{ m.nav.share }}</span><span class="hidden sm:inline">{{ m.nav.shareImport }}</span><span v-if="friends.length" class="opacity-70"> · {{ friends.length }}</span>
    </button>
  </nav>
</template>
