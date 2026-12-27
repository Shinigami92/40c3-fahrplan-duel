<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';

/** Native <dialog>: bottom sheet on phones, centred card on wider screens. */
const props = defineProps<{ open: boolean; label: string; wide?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const el = ref<HTMLDialogElement>();

watch(
  () => [props.open, el.value] as const,
  ([open, d]) => {
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      d.focus(); // start at the top instead of focusing the first button
      document.documentElement.style.overflow = 'hidden';
    } else if (!open && d.open) d.close();
  },
  { immediate: true },
);
/** Dialogs can be stacked (a talk opened from a friend's plan): the page stays locked until the last one closes. */
const unlock = () => (document.documentElement.style.overflow = document.querySelector('dialog[open]') ? 'hidden' : '');
const onClose = () => {
  unlock();
  emit('close');
};
onBeforeUnmount(() => (document.documentElement.style.overflow = ''));
</script>

<template>
  <dialog
    ref="el"
    tabindex="-1"
    :aria-label="label"
    class="bg-card text-ink m-0 mt-auto flex max-h-[90dvh] w-full max-w-none flex-col overflow-hidden rounded-t-[20px] outline-none p-0 pb-[env(safe-area-inset-bottom)] not-open:hidden md:m-auto md:rounded-[20px] md:pb-0"
    :class="wide ? 'md:max-w-2xl' : 'md:max-w-xl'"
    @close="onClose"
    @click.self="el?.close()"
  >
    <slot />
  </dialog>
</template>
