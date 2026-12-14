import { ref, watch } from 'vue';

/** Per-device preferences that are not part of a shared plan. */
const KEYS = '40c3-shortcuts';
const read = () => {
  try {
    return localStorage.getItem(KEYS) !== 'off';
  } catch {
    return true;
  }
};
/** Single-key shortcuts in the duel (WCAG 2.1.4: they can be turned off). */
export const shortcuts = ref(read());
watch(shortcuts, (on) => {
  try {
    localStorage.setItem(KEYS, on ? 'on' : 'off');
  } catch {
    /* storage disabled */
  }
});
