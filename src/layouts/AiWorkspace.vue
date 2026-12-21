<script setup lang="ts">
import { computed, defineAsyncComponent, shallowRef, useTemplateRef, watch } from 'vue';
import type { AiActivity } from '@/features/ai/use-ai-assistant';
import { useQuery } from '@tanstack/vue-query';
import { aiQueryKeys, getAiStatus } from '@/api/ai';
import { useOverlayFocus } from './use-overlay-focus';

// AI modified: each authorized workspace has one lazy sheet shared by every launcher.
const props = defineProps<{ context: string; owner: string }>();
const AiAssistantSheet = defineAsyncComponent(() => import('@/features/ai/AiAssistantSheet.vue'));
const sheet = useTemplateRef<InstanceType<typeof AiAssistantSheet>>('sheet');
const hasOpened = shallowRef(false);
const isOpen = shallowRef(false);
const restoreFocus = useOverlayFocus(isOpen, 'button[data-shell-trigger="ai"]');
const { data: status } = useQuery({
  queryKey: aiQueryKeys.status(props.context),
  queryFn: ({ signal }) => getAiStatus(signal),
  retry: false,
  staleTime: 300000,
});
function open() {
  if (!status.value?.enabled) return;
  hasOpened.value = true;
  isOpen.value = true;
}
// AI modified: remember only a per-tab hint. Opening the sheet rechecks the task and never grants consent.
const reminderKey = 'gvueter-lite.ai-approval.v1:' + props.owner;
const activity = computed<AiActivity | undefined>(() => {
  if (!status.value?.enabled) return;
  if (sheet.value) return sheet.value.activity;
  try {
    return sessionStorage.getItem(reminderKey) === '1' ? 'approval' : 'idle';
  } catch {
    return 'idle';
  }
});
watch(activity, (current) => {
  if (!current) {
    isOpen.value = false;
    hasOpened.value = false;
    return;
  }
  try {
    if (current === 'approval') sessionStorage.setItem(reminderKey, '1');
    else if (current === 'idle') sessionStorage.removeItem(reminderKey);
  } catch {
    // The live indicator still works when browser storage is unavailable.
  }
});
defineExpose({ activity, open });
</script>

<template>
  <AiAssistantSheet
    v-if="status?.enabled && hasOpened"
    ref="sheet"
    v-model:open="isOpen"
    :model="status.model"
    @close="!isOpen && restoreFocus()"
  />
</template>
