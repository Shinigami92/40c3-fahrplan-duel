import { computed, ref, watch } from 'vue';
import { de } from './de';
import { en } from './en';

export type Locale = 'en' | 'de';
const KEY = '40c3-lang';

function initial(): Locale {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'de') return saved;
  } catch {
    /* storage disabled */
  }
  return (navigator.languages ?? [navigator.language]).some((l) => l?.toLowerCase().startsWith('de')) ? 'de' : 'en';
}

export const locale = ref<Locale>(initial());
/** The messages of the current language; `m.value.x` in scripts, `m.x` in templates. */
export const m = computed(() => (locale.value === 'de' ? de : en));

watch(
  locale,
  (l) => {
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* storage disabled */
    }
    document.documentElement.lang = l;
    document.title = m.value.appName;
  },
  { immediate: true },
);

export const toggleLocale = () => (locale.value = locale.value === 'de' ? 'en' : 'de');

/** "Sun 27 Dec" / "So., 27. Dez." for an ISO date (the date part is Hamburg local). */
export const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat(m.value.intl, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));

export const dateTime = (iso: string) => new Date(iso).toLocaleString(m.value.intl, { dateStyle: 'medium', timeStyle: 'short' });
