<script setup lang="ts">
import { watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ShareDialog from './components/ShareDialog.vue';
import TalkSheet from './components/TalkSheet.vue';
import Toast from './components/Toast.vue';
import { catalog, loadError } from './lib/data';
import { openShare } from './lib/model';
import { me } from './lib/store';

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

// Forget decisions about talks that left the Fahrplan.
watch(
  catalog,
  (cat) => {
    if (!cat) return;
    me.dec = me.dec.filter((d) => Object.values(d).flat().every((v) => typeof v !== 'string' || cat.byId[v]));
    me.pin = me.pin.filter((id) => cat.byId[id]);
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="loadError" class="grid min-h-dvh place-content-center gap-2 p-6 text-center">
    <h1 class="text-3xl">40C3 Fahrplan duel</h1>
    <p>Could not load the schedule ({{ loadError }}). Check your connection and reload.</p>
  </div>
  <div v-else-if="!catalog" class="grid min-h-dvh place-content-center gap-2 p-6 text-center">
    <h1 class="text-3xl">40C3 Fahrplan duel</h1>
    <p>Loading the Fahrplan…</p>
  </div>
  <template v-else>
    <RouterView />
    <TalkSheet />
    <ShareDialog />
  </template>
  <Toast />
</template>
