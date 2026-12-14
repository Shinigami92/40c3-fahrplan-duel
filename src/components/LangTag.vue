<script setup lang="ts">
import { m } from '../i18n';
import { lang2 } from '../lib/util';

/** "EN" on screen, "English" for screen readers. */
defineProps<{ lang: string }>();
</script>

<template>
  <span aria-hidden="true">{{ lang2(lang) }}</span><span class="sr-only">{{ m.langName[lang] ?? lang }}</span>
</template>
