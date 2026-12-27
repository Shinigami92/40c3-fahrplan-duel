<script setup lang="ts">
import { nextTick, watch, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import FriendPlan from './components/FriendPlan.vue';
import ShareDialog from './components/ShareDialog.vue';
import TalkSheet from './components/TalkSheet.vue';
import Toast from './components/Toast.vue';
import { m } from './i18n';
import { catalog, loadError } from './lib/data';
import { hasPlanToday, openShare } from './lib/model';
import { friends, me, renameTalks, replaceState, snapshot } from './lib/store';

const route = useRoute();
const router = useRouter();

// Share links look like …/#/import/<code>: open the import dialog once the schedule is loaded.
watch(
  () => [route.name, catalog.value] as const,
  ([name, cat]) => {
    if (name !== 'import' || !cat) return;
    const code = String(route.params.code ?? '');
    router.replace('/');
    openShare(code);
  },
  { immediate: true },
);

// One title per screen, and after moving between screens focus goes to the new screen's heading,
// so screen readers announce where you are (as on a full page load).
watchEffect(() => {
  const t = m.value;
  document.title = route.name === 'plan' ? t.common.page(t.plan.title) : route.name === 'duel' ? t.common.page(t.common.compare) : t.appName;
});
watch(
  () => route.name,
  async (_to, from) => {
    if (!from || from === 'import') return;
    await nextTick();
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  },
);

// Carry decisions over to talks whose id changed, and forget those about talks that left the Fahrplan.
watch(
  catalog,
  (cat) => {
    if (!cat) return;
    if (Object.keys(cat.alias).length) {
      replaceState(renameTalks(snapshot(), cat.alias));
      friends.value = friends.value.map((f) => ({ ...f, state: renameTalks(f.state, cat.alias) }));
    }
    me.dec = me.dec.filter((d) => Object.values(d).flat().every((v) => typeof v !== 'string' || cat.byId[v]));
    me.pin = me.pin.filter((id) => cat.byId[id]);
    me.opt = me.opt.filter((id) => cat.byId[id]);
  },
  { immediate: true },
);

// Opening the app during the congress starts on the plan, if there is one for today. Only once and only from the
// start page: the settings stay reachable from the plan, and share links and links to a screen work as always.
let opened = false;
watch(
  () => [route.name, catalog.value] as const,
  ([name, cat]) => {
    if (opened || !name || !cat) return;
    opened = true;
    if (name === 'start' && hasPlanToday.value) router.replace('/plan');
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="loadError" role="alert" class="grid min-h-dvh place-content-center gap-2 p-6 text-center">
    <h1 class="text-3xl">{{ m.appName }}</h1>
    <p>{{ m.loadError(loadError) }}</p>
  </div>
  <div v-else-if="!catalog" class="grid min-h-dvh place-content-center gap-2 p-6 text-center">
    <h1 class="text-3xl">{{ m.appName }}</h1>
    <p>{{ m.loading }}</p>
  </div>
  <template v-else>
    <main><RouterView /></main>
    <TalkSheet />
    <ShareDialog />
    <FriendPlan />
  </template>
  <Toast />
</template>
