<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { cat, planSize, shareDialog } from '../lib/model';
import { backupJson, decodeShare, encodeShare, readBackup, shareLink, type Backup, type Shared } from '../lib/share';
import { friends, me, profile, replaceState, snapshot } from '../lib/store';
import { downloadFile } from '../lib/ics';
import { pl, uid } from '../lib/util';
import Modal from './Modal.vue';

const code = ref('');
const notice = ref<{ msg: string; undo?: () => void; bad?: boolean } | null>(null);
const say = (msg: string, undo?: () => void, bad = false) => (notice.value = { msg, undo, bad });

// ---------- your code ----------
let encTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => shareDialog.open && `${profile.name}\n${JSON.stringify(me)}`,
  (on) => {
    if (!on) return;
    clearTimeout(encTimer);
    encTimer = setTimeout(async () => (code.value = await encodeShare(me, profile.name.trim())), 150);
  },
  { immediate: true },
);
const link = computed(() => (code.value ? shareLink(code.value) : ''));
const canShare = typeof navigator.share === 'function';

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    say(`${what} copied.`);
  } catch {
    say('Copying isn’t allowed here. Select the code below and copy it by hand.', undefined, true);
    showCode.value = true;
  }
}
async function nativeShare() {
  try {
    await navigator.share({ title: '40C3 Fahrplan duel', text: `${profile.name.trim() || 'My'} 40C3 plan`, url: link.value });
  } catch (err) {
    if ((err as Error).name !== 'AbortError') say('Sharing failed. Copy the link instead.', undefined, true);
  }
}
const showCode = ref(false);

// ---------- import ----------
const input = ref('');
const preview = ref<Shared | null>(null);
const friendName = ref('');
const previewTalks = computed(() => (preview.value ? planSize(preview.value.state) : 0));
const existing = computed(() => friends.value.find((f) => f.name.toLowerCase() === (friendName.value.trim() || preview.value?.name || '').toLowerCase()));

watch(
  () => shareDialog.open,
  (open) => {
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
    friendName.value = preview.value.name;
    notice.value = null;
  } catch (err) {
    say((err as Error).message, undefined, true);
  }
}
function addFriend() {
  const p = preview.value;
  const name = friendName.value.trim();
  if (!p || !name) return;
  const before = friends.value.slice();
  const old = existing.value;
  const f = { id: old?.id ?? uid(), name, state: p.state, added: new Date().toISOString() };
  friends.value = old ? friends.value.map((x) => (x.id === f.id ? f : x)) : [...friends.value, f];
  say(`${old ? 'Updated' : 'Added'} ${name}. Their talks are marked in your plan and duels.`, () => (friends.value = before));
  clearImport();
}
function useAsMine() {
  const p = preview.value;
  if (!p) return;
  const before = snapshot();
  replaceState(p.state);
  say(`Your decisions and settings were replaced (${pl(p.state.dec.length, 'decision')}).`, () => replaceState(before));
  clearImport();
}
function clearImport() {
  preview.value = null;
  input.value = '';
  shareDialog.code = '';
}

// ---------- friends ----------
function removeFriend(id: string) {
  const before = friends.value.slice();
  const f = friends.value.find((x) => x.id === id);
  friends.value = friends.value.filter((x) => x.id !== id);
  say(`Removed ${f?.name}.`, () => (friends.value = before));
}

// ---------- backup file ----------
function downloadBackup() {
  downloadFile(`40c3-duel-backup-${new Date().toISOString().slice(0, 10)}.json`, backupJson({ name: profile.name, state: snapshot(), friends: friends.value }), 'application/json');
  say('Backup downloaded.');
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
    say((err as Error).message, undefined, true);
  }
}
function restore() {
  const b = pendingBackup.value;
  if (!b) return;
  const before = { state: snapshot(), name: profile.name, friends: friends.value.slice() };
  replaceState(b.state);
  profile.name = b.name;
  friends.value = b.friends;
  pendingBackup.value = null;
  say('Backup restored.', () => {
    replaceState(before.state);
    profile.name = before.name;
    friends.value = before.friends;
  });
}
</script>

<template>
  <Modal :open="shareDialog.open" label="Share and import" wide @close="shareDialog.open = false">
    <div class="border-line flex items-center gap-3 border-b px-[18px] py-3">
      <h2 class="flex-1 text-[22px]">Share &amp; import</h2>
      <button class="btn btn-alt btn-sm" @click="shareDialog.open = false">Done</button>
    </div>
    <div class="overflow-auto overscroll-contain px-[18px] pb-5">
      <p
        v-if="notice"
        role="status"
        class="sticky top-0 z-10 mt-3 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium"
        :class="notice.bad ? 'bg-nope text-white' : 'bg-ink text-card'"
      >
        <span class="flex-1">{{ notice.msg }}</span>
        <button v-if="notice.undo" class="font-bold text-[#ffd27a]" @click="notice.undo(), (notice = null)">Undo</button>
      </p>

      <section class="py-4">
        <h3 class="mb-1 text-lg">Share your plan</h3>
        <p class="text-mute mb-3 text-sm">
          The link holds all your decisions, preferences and hand-picked talks; nothing is uploaded anywhere. Open it on another device to move there, or send it to friends so they can add
          you.
        </p>
        <label class="mb-1 block text-sm font-semibold" for="my-name">Your name for friends</label>
        <input id="my-name" v-model="profile.name" class="field mb-3" maxlength="40" placeholder="e.g. Alex" autocomplete="nickname" />
        <div class="flex flex-wrap gap-2">
          <button v-if="canShare" class="btn btn-pick flex-[1_1_140px]" :disabled="!code" @click="nativeShare">Share link…</button>
          <button class="btn flex-[1_1_140px]" :class="canShare ? 'btn-alt' : 'btn-pick'" :disabled="!code" @click="copy(link, 'Link')">Copy link</button>
          <button class="btn btn-alt flex-[1_1_140px]" :disabled="!code" @click="copy(code, 'Code')">Copy code</button>
        </div>
        <details class="mt-2" :open="showCode">
          <summary class="text-like flex min-h-11 cursor-pointer items-center text-sm font-semibold">Show the code ({{ code.length }} characters)</summary>
          <textarea class="field h-28 font-mono text-xs break-all" readonly :value="code" aria-label="Your share code" @focus="($event.target as HTMLTextAreaElement).select()" />
        </details>
      </section>

      <section class="border-line border-t py-4">
        <h3 class="mb-1 text-lg">Import a code or link</h3>
        <p class="text-mute mb-3 text-sm">Paste what a friend sent you, or your own code from another device.</p>
        <textarea v-model="input" class="field h-20 font-mono text-xs break-all" placeholder="Paste a link or code" aria-label="Code or link to import" @input="preview = null" />
        <button class="btn btn-alt mt-2 w-full" :disabled="!input.trim()" @click="read">Read code</button>
        <div v-if="preview" class="bg-soft mt-3 rounded-2xl p-4">
          <p class="font-semibold">{{ preview.name || 'Someone' }}’s plan</p>
          <p class="text-mute mb-3 text-sm">{{ pl(previewTalks, 'talk') }} planned · {{ pl(preview.state.dec.length, 'decision') }}</p>
          <label class="mb-1 block text-sm font-semibold" for="friend-name">Friend’s name</label>
          <input id="friend-name" v-model="friendName" class="field bg-card mb-3" maxlength="40" placeholder="Name" />
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-pick flex-[1_1_180px]" :disabled="!friendName.trim()" @click="addFriend">{{ existing ? `Update ${existing.name}` : 'Add as friend' }}</button>
            <button class="btn btn-alt flex-[1_1_180px]" @click="useAsMine">Use as my own plan</button>
          </div>
          <p class="text-mute mt-2 text-xs">“Use as my own plan” replaces your decisions and preferences. You can undo it right after.</p>
        </div>
      </section>

      <section class="border-line border-t py-4">
        <h3 class="mb-1 text-lg">Friends</h3>
        <p v-if="!friends.length" class="text-mute text-sm">No friends added yet. Their planned talks show up as badges next to yours.</p>
        <ul v-else>
          <li v-for="f in friends" :key="f.id" class="border-line flex items-center gap-3 border-t py-2 first:border-t-0">
            <span class="flex-1"
              ><b>{{ f.name }}</b> <span class="text-mute text-sm">· {{ pl(planSize(f.state), 'talk') }}</span></span
            >
            <button class="btn btn-alt btn-sm" @click="removeFriend(f.id)">Remove</button>
          </li>
        </ul>
        <p v-if="friends.length" class="text-mute mt-2 text-xs">To update a friend, import their new code under the same name.</p>
      </section>

      <section class="border-line border-t pt-4">
        <h3 class="mb-1 text-lg">Backup file</h3>
        <p class="text-mute mb-3 text-sm">Everything in one file: your decisions, preferences, name and friends.</p>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-alt flex-[1_1_180px]" @click="downloadBackup">Download backup</button>
          <label class="btn btn-alt flex-[1_1_180px] cursor-pointer">Restore from file<input type="file" accept="application/json,.json" class="sr-only" @change="pickFile" /></label>
        </div>
        <div v-if="pendingBackup" class="bg-soft mt-3 rounded-2xl p-4">
          <p class="mb-3 text-sm">
            Backup{{ pendingBackup.name ? ` of ${pendingBackup.name}` : '' }}: {{ pl(pendingBackup.state.dec.length, 'decision') }}, {{ pl(pendingBackup.friends.length, 'friend') }}. Restoring
            replaces everything here.
          </p>
          <div class="flex gap-2">
            <button class="btn btn-pick flex-1" @click="restore">Restore</button>
            <button class="btn btn-alt flex-1" @click="pendingBackup = null">Cancel</button>
          </div>
        </div>
      </section>
    </div>
  </Modal>
</template>
