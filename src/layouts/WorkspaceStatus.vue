<script setup lang="ts">
import { computed, onScopeDispose, shallowRef, watch } from 'vue';
import { useOnline, useEventListener, useIntervalFn } from '@vueuse/core';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';
const props = defineProps<{
  active: boolean;
  confirmRefresh: (isCurrentRelease: () => boolean) => Promise<void>;
}>();
const { t } = useAppI18n();
const online = useOnline();
const pending = shallowRef('');
const confirming = shallowRef(false);
const enabled =
  import.meta.env.VITE_CHECK_UPDATES === 'true' ||
  (import.meta.env.PROD &&
    import.meta.env.MODE !== 'mock-demo' &&
    import.meta.env.VITE_CHECK_UPDATES !== 'false');
const canCheck = computed(() => enabled && props.active && online.value);
const seen = new Set<string>();
let controller: AbortController | undefined;
// AI modified: compare against the running build, including after a tab has slept through deployment.
async function checkVersion() {
  if (!canCheck.value || document.hidden || controller) return;
  const run = new AbortController();
  controller = run;
  try {
    const response = await fetch(import.meta.env.BASE_URL + 'version.json', {
      cache: 'no-store',
      signal: run.signal,
    });
    if (!response.ok) return;
    const manifest: unknown = await response.json();
    if (run.signal.aborted || !manifest || typeof manifest !== 'object' || !('version' in manifest))
      return;
    const version = manifest.version;
    if (typeof version !== 'string' || !version || version === pending.value) return;
    // AI modified: retire an obsolete prompt after rollback, including to a previously seen build.
    pending.value = version !== __APP_BUILD_ID__ && !seen.has(version) ? version : '';
    if (pending.value) seen.add(version);
  } catch {
    /* A temporarily unavailable manifest is retried on the next check. */
  } finally {
    if (controller === run) controller = undefined;
  }
}
if (enabled) {
  useIntervalFn(checkVersion, 300_000);
  useEventListener(document, 'visibilitychange', checkVersion);
  watch(canCheck, (allowed) => (allowed ? void checkVersion() : controller?.abort()), {
    immediate: true,
  });
  onScopeDispose(() => controller?.abort());
}
async function refresh() {
  const release = pending.value;
  if (!release || confirming.value) return;
  confirming.value = true;
  try {
    // AI modified: the user may still be confirming when the target release is rolled back.
    if (props.active) await props.confirmRefresh(() => online.value && pending.value === release);
  } finally {
    confirming.value = false;
  }
}
</script>
<template>
  <div
    v-if="active && (!online || pending)"
    role="status"
    class="flex flex-wrap items-center gap-2 border-b bg-muted px-4 py-1 text-sm"
  >
    <span v-if="!online">{{ t('shell.offline') }}</span>
    <template v-else
      ><span>{{ t('shell.updateReady') }}</span>
      <Button size="sm" :disabled="confirming" @click="refresh">{{
        t('clientError.reload')
      }}</Button>
      <Button size="sm" variant="ghost" :disabled="confirming" @click="pending = ''">{{
        t('shell.later')
      }}</Button></template
    >
  </div>
</template>
