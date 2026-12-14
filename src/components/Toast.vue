<script setup lang="ts">
import { m } from '../i18n';
import { holdToast, toastState } from '../lib/model';

const undo = () => {
  toastState.undo?.();
  toastState.msg = '';
};
</script>

<template>
  <div
    role="status"
    class="fixed bottom-[calc(env(safe-area-inset-bottom)+24px)] left-1/2 z-50 flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-2.5 rounded-full bg-[#14110f] py-2 pr-2 pl-[18px] text-sm text-white shadow-[0_8px_24px_rgb(0_0_0/.3)] transition-opacity"
    :class="toastState.msg ? 'opacity-100' : 'pointer-events-none opacity-0'"
    @mouseenter="holdToast(true)"
    @mouseleave="holdToast(false)"
    @focusin="holdToast(true)"
    @focusout="holdToast(false)"
  >
    <span>{{ toastState.msg }}</span>
    <button v-if="toastState.msg && toastState.undo" class="min-h-9 px-2.5 font-bold text-[#ffd27a]" @click="undo">{{ m.common.undo }}</button>
  </div>
</template>
