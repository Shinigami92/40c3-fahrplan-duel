<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { m } from '../i18n';
import { cat, friendSheet, planned, planSize, shareDialog } from '../lib/model';
import { backupJson, decodeShare, encodePlan, encodeShare, readBackup, shareLink, type Backup, type Shared } from '../lib/share';
import { friends, me, pidKey, profile, renameTalks, replaceState, snapshot } from '../lib/store';
import { downloadFile } from '../lib/ics';
import { uid } from '../lib/util';
import Modal from './Modal.vue';
import QrCode from './QrCode.vue';

const code = ref('');
const notice = ref<{ msg: string; undo?: () => void; bad?: boolean } | null>(null);
const say = (msg: string, undo?: () => void, bad = false) => (notice.value = { msg, undo, bad });
const t = computed(() => m.value.share);
/** share.ts and readBackup throw message keys */
const fail = (err: unknown) => say(t.value.errors[(err as Error).message] ?? (err as Error).message, undefined, true);

// ---------- your code ----------
let encTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => shareDialog.open && `${profile.name}\n${JSON.stringify(me)}`,
  (on) => {
    if (!on) return;
    clearTimeout(encTimer);
    encTimer = setTimeout(async () => (code.value = await encodeShare(cat.value, me, profile.name.trim(), profile.id)), 150);
  },
  { immediate: true },
);
const link = computed(() => (code.value ? shareLink(code.value) : ''));
/** The QR code carries only the planned talks: a full code is too dense to scan from a screen. */
const qrFull = ref(false);
const qrLink = computed(() => {
  if (!shareDialog.open) return '';
  if (qrFull.value) return link.value;
  return planned.value.size ? shareLink(encodePlan(cat.value, [...planned.value], profile.name.trim(), profile.id)) : '';
});
const canShare = typeof navigator.share === 'function';

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    say(done);
  } catch {
    say(t.value.copyBlocked, undefined, true);
    showCode.value = true;
  }
}
async function nativeShare() {
  try {
    await navigator.share({ title: m.value.appName, text: t.value.shareMessage(profile.name.trim()), url: link.value });
  } catch (err) {
    if ((err as Error).name !== 'AbortError') say(t.value.shareFailed, undefined, true);
  }
}
const showCode = ref(false);

// ---------- import ----------
const input = ref('');
const preview = ref<Shared | null>(null);
const friendName = ref('');
const previewTalks = computed(() => (preview.value ? planSize(preview.value.state) : 0));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Your own code (another device of yours, or your own QR scanned). */
const isMine = computed(() => !!preview.value?.pid && pidKey(preview.value.pid) === pidKey(profile.id));
/** The friend this code updates: same device id, or, for older codes without one, the same name. */
const existing = computed(() => {
  const p = preview.value;
  if (!p) return undefined;
  if (p.pid) return friends.value.find((f) => pidKey(f.pid) === pidKey(p.pid));
  return friends.value.find((f) => same(f.name, friendName.value || p.name));
});
/** Another friend already has this name. */
const taken = (name: string) => friends.value.some((f) => same(f.name, name) && f.id !== existing.value?.id);
const nameTaken = computed(() => !!friendName.value.trim() && taken(friendName.value));

// also when a link is opened while the dialog is already up
watch(
  () => [shareDialog.open, shareDialog.code] as const,
  ([open]) => {
    notice.value = null;
    if (open && shareDialog.code) {
      input.value = shareDialog.code;
      read();
    }
  },
  { immediate: true },
);

async function read() {
  preview.value = null;
  if (!input.value.trim()) return;
  try {
    preview.value = await decodeShare(input.value, cat.value);
    // a different person with a name you already use: suggest "Alex 2" instead of replacing Alex
    const base = preview.value.name;
    let name = base;
    for (let i = 2; name && taken(name); i++) name = `${base} ${i}`;
    friendName.value = name;
    notice.value = null;
  } catch (err) {
    fail(err);
  }
}
function addFriend() {
  const p = preview.value;
  const name = friendName.value.trim();
  if (!p || !name || nameTaken.value || isMine.value) return;
  const before = friends.value.slice();
  const old = existing.value;
  const f = { id: old?.id ?? uid(), ...(p.pid ? { pid: p.pid } : {}), name, state: p.state, added: new Date().toISOString() };
  friends.value = old ? friends.value.map((x) => (x.id === f.id ? f : x)) : [...friends.value, f];
  say(t.value.friendAdded(name, !!old), () => (friends.value = before));
  clearImport();
}
function useAsMine() {
  const p = preview.value;
  if (!p) return;
  const before = snapshot();
  replaceState(p.state);
  say(t.value.replaced(p.state.dec.length), () => replaceState(before));
  clearImport();
}
function clearImport() {
  preview.value = null;
  input.value = '';
  shareDialog.code = '';
}

// ---------- friends ----------
function seePlan(id: string) {
  shareDialog.open = false;
  friendSheet.value = id;
}
function removeFriend(id: string) {
  const before = friends.value.slice();
  const f = friends.value.find((x) => x.id === id);
  friends.value = friends.value.filter((x) => x.id !== id);
  say(t.value.removed(f?.name ?? ''), () => (friends.value = before));
}

// ---------- backup file ----------
function downloadBackup() {
  downloadFile(`40c3-duel-backup-${new Date().toISOString().slice(0, 10)}.json`, backupJson({ name: profile.name, pid: profile.id, state: snapshot(), friends: friends.value }), 'application/json');
  say(t.value.backupDownloaded);
}
const pendingBackup = ref<Backup | null>(null);
async function pickFile(ev: Event) {
  const f = (ev.target as HTMLInputElement).files?.[0];
  (ev.target as HTMLInputElement).value = '';
  if (!f) return;
  try {
    pendingBackup.value = readBackup(await f.text());
    notice.value = null;
  } catch (err) {
    fail(err);
  }
}
function restore() {
  const b = pendingBackup.value;
  if (!b) return;
  const before = { state: snapshot(), name: profile.name, friends: friends.value.slice() };
  // backups from before a talk id changed
  const alias = cat.value.alias;
  replaceState(renameTalks(b.state, alias));
  profile.name = b.name;
  if (b.pid) profile.id = b.pid;
  friends.value = b.friends.map((f) => ({ ...f, state: renameTalks(f.state, alias) }));
  pendingBackup.value = null;
  say(t.value.restored, () => {
    replaceState(before.state);
    profile.name = before.name;
    friends.value = before.friends;
  });
}
</script>

<template>
  <Modal :open="shareDialog.open" :label="t.title" wide @close="shareDialog.open = false">
    <div class="border-line flex items-center gap-3 border-b px-[18px] py-3">
      <h2 class="flex-1 text-[22px]">{{ t.title }}</h2>
      <button class="btn btn-alt btn-sm" @click="shareDialog.open = false">{{ t.done }}</button>
    </div>
    <div class="overflow-auto overscroll-contain px-[18px] pb-5">
      <!-- always in the DOM, so screen readers notice when a message appears -->
      <div role="status" class="sticky top-0 z-10">
        <p v-if="notice" class="mt-3 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium" :class="notice.bad ? 'bg-nope text-white' : 'bg-ink text-card'">
          <span class="flex-1">{{ notice.msg }}</span>
          <button v-if="notice.undo" class="font-bold text-[#ffd27a]" @click="notice.undo(), (notice = null)">{{ m.common.undo }}</button>
        </p>
      </div>

      <section class="py-4">
        <h3 class="mb-1 text-lg">{{ t.shareTitle }}</h3>
        <p class="text-mute mb-3 text-sm">{{ t.shareText }}</p>
        <label class="mb-1 block text-sm font-semibold" for="my-name">{{ t.yourName }}</label>
        <input id="my-name" v-model="profile.name" class="field mb-3" maxlength="40" :placeholder="t.namePlaceholder" autocomplete="nickname" />
        <div class="flex flex-wrap gap-2">
          <button v-if="canShare" class="btn btn-pick flex-[1_1_140px]" :disabled="!code" @click="nativeShare">{{ t.shareLink }}</button>
          <button class="btn flex-[1_1_140px]" :class="canShare ? 'btn-alt' : 'btn-pick'" :disabled="!code" @click="copy(link, t.linkCopied)">{{ t.copyLink }}</button>
          <button class="btn btn-alt flex-[1_1_140px]" :disabled="!code" @click="copy(code, t.codeCopied)">{{ t.copyCode }}</button>
        </div>
        <div class="bg-soft mt-3 rounded-2xl p-4">
          <div class="flex flex-col items-center gap-3 text-center sm:flex-row sm:items-center sm:text-left">
            <QrCode v-if="qrLink" :text="qrLink" :label="t.qrLabel" class="shrink-0" :class="qrFull ? 'w-full max-w-72 sm:size-60' : 'size-52 sm:size-44'" />
            <div>
              <p class="font-semibold">{{ qrFull ? t.qrFullTitle : t.qrTitle }}</p>
              <p class="text-mute text-sm">{{ qrFull ? t.qrFullText(me.dec.length) : qrLink ? t.qrText(planned.size) : t.qrEmpty }}</p>
            </div>
          </div>
          <label class="mt-3 flex min-h-11 items-center gap-2.5 text-sm font-medium">
            <input v-model="qrFull" type="checkbox" class="size-5 shrink-0 accent-(--color-like)" />
            {{ t.qrFull }}
          </label>
        </div>
        <details class="mt-2" :open="showCode">
          <summary class="text-like flex min-h-11 cursor-pointer items-center text-sm font-semibold">{{ t.showCode(code.length) }}</summary>
          <textarea class="field h-28 font-mono text-xs break-all" readonly :value="code" :aria-label="t.codeLabel" @focus="($event.target as HTMLTextAreaElement).select()" />
        </details>
      </section>

      <section class="border-line border-t py-4">
        <h3 class="mb-1 text-lg">{{ t.importTitle }}</h3>
        <p class="text-mute mb-3 text-sm">{{ t.importText }}</p>
        <textarea v-model="input" class="field h-20 font-mono text-xs break-all" :placeholder="t.pastePlaceholder" :aria-label="t.importLabel" @input="preview = null" />
        <button class="btn btn-alt mt-2 w-full" :disabled="!input.trim()" @click="read">{{ t.read }}</button>
        <div v-if="preview" class="bg-soft mt-3 rounded-2xl p-4">
          <p class="font-semibold">{{ t.whosePlan(preview.name) }}</p>
          <p class="text-mute mb-3 text-sm">{{ preview.snapshot ? t.snapshotStats(previewTalks) : t.previewStats(previewTalks, preview.state.dec.length) }}</p>
          <p v-if="isMine" class="mb-3 text-sm font-medium">{{ t.ownCode }}</p>
          <template v-else>
            <label class="mb-1 block text-sm font-semibold" for="friend-name">{{ t.friendName }}</label>
            <input
              id="friend-name"
              v-model="friendName"
              class="field bg-card"
              maxlength="40"
              :placeholder="t.friendPlaceholder"
              :aria-invalid="nameTaken"
              :aria-describedby="nameTaken ? 'friend-name-taken' : undefined"
            />
            <p v-if="nameTaken" id="friend-name-taken" class="text-nope mt-1 text-sm font-medium">{{ t.nameTaken(friendName.trim()) }}</p>
          </template>
          <div class="mt-3 flex flex-wrap gap-2">
            <button v-if="!isMine" class="btn btn-pick flex-[1_1_180px]" :disabled="!friendName.trim() || nameTaken" @click="addFriend">
              {{ existing ? t.updateFriend(existing.name) : t.addFriend }}
            </button>
            <button v-if="!preview.snapshot" class="btn flex-[1_1_180px]" :class="isMine ? 'btn-pick' : 'btn-alt'" @click="useAsMine">{{ t.useAsMine }}</button>
          </div>
          <p v-if="!preview.snapshot" class="text-mute mt-2 text-xs">{{ t.useAsMineNote }}</p>
        </div>
      </section>

      <section class="border-line border-t py-4">
        <h3 class="mb-1 text-lg">{{ t.friendsTitle }}</h3>
        <p v-if="!friends.length" class="text-mute text-sm">{{ t.noFriends }}</p>
        <ul v-else>
          <li v-for="f in friends" :key="f.id" class="border-line flex items-center gap-3 border-t py-2 first:border-t-0">
            <span class="flex-1"
              ><b>{{ f.name }}</b> <span class="text-mute text-sm">· {{ m.plural.talks(planSize(f.state)) }}</span></span
            >
            <button class="btn btn-alt btn-sm" @click="seePlan(f.id)">{{ m.friend.see }}<span class="sr-only">: {{ f.name }}</span></button>
            <button class="btn btn-alt btn-sm" @click="removeFriend(f.id)">{{ t.remove }}<span class="sr-only">: {{ f.name }}</span></button>
          </li>
        </ul>
        <p v-if="friends.length" class="text-mute mt-2 text-xs">{{ t.updateNote }}</p>
      </section>

      <section class="border-line border-t pt-4">
        <h3 class="mb-1 text-lg">{{ t.backupTitle }}</h3>
        <p class="text-mute mb-3 text-sm">{{ t.backupText }}</p>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-alt flex-[1_1_180px]" @click="downloadBackup">{{ t.downloadBackup }}</button>
          <label class="btn btn-alt flex-[1_1_180px] cursor-pointer">{{ t.restoreFile }}<input type="file" accept="application/json,.json" class="sr-only" @change="pickFile" /></label>
        </div>
        <div v-if="pendingBackup" class="bg-soft mt-3 rounded-2xl p-4">
          <p class="mb-3 text-sm">{{ t.backupSummary(pendingBackup.name, pendingBackup.state.dec.length, pendingBackup.friends.length) }}</p>
          <div class="flex gap-2">
            <button class="btn btn-pick flex-1" @click="restore">{{ t.restore }}</button>
            <button class="btn btn-alt flex-1" @click="pendingBackup = null">{{ t.cancel }}</button>
          </div>
        </div>
      </section>
    </div>
  </Modal>
</template>
