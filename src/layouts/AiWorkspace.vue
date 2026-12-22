<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import { useAppI18n } from '@/locales';
import { computed, defineAsyncComponent, shallowRef, useTemplateRef, watch } from 'vue';
import type { AiActivity } from '@/features/ai/use-ai-assistant';
import { useQuery } from '@tanstack/vue-query';
import { aiQueryKeys, getAiStatus } from '@/api/ai';
import { useOverlayFocus } from './use-overlay-focus';

// AI modified: each authorized workspace has one lazy sheet shared by every launcher.
const props = defineProps<{ context: string; owner: string; sidebarWidth: number }>();
const AiAssistantSheet = defineAsyncComponent(() => import('@/features/ai/AiAssistantSheet.vue'));
const sheet = useTemplateRef<InstanceType<typeof AiAssistantSheet>>('sheet');
const hasOpened = shallowRef(false);
const isOpen = shallowRef(false);
const { t } = useAppI18n();
// AI modified: keep the optional dock's storage and viewport tracking out of the login bundle.
const viewport = shallowRef(window.innerWidth);
useEventListener(window, 'resize', () => {
  viewport.value = window.innerWidth;
});
const isDocked = computed(
  () => viewport.value >= 1024 && viewport.value - props.sidebarWidth >= 800,
);
const widthKey = 'gvueter-lite:ai:panel-width:' + props.owner;
const preferredWidth = shallowRef(420);
try {
  const saved = Number(localStorage.getItem(widthKey));
  if (saved >= 360 && saved <= 720) preferredWidth.value = saved;
} catch {
  // The dock remains usable without persistent browser storage.
}
const isExpanded = shallowRef(false);
const isResizing = shallowRef(false);
// AI modified: reserve a usable main column, without overwriting the saved width on small screens.
const maxWidth = computed(() =>
  Math.max(360, Math.min(720, viewport.value - props.sidebarWidth - 440)),
);
const expandedWidth = computed(() =>
  Math.min(maxWidth.value, 680, Math.round(viewport.value * 0.52)),
);
const columnWidth = computed(() => {
  if (!isDocked.value || !isOpen.value) return 0;
  const width = isExpanded.value
    ? Math.max(preferredWidth.value, expandedWidth.value)
    : preferredWidth.value;
  return Math.min(maxWidth.value, Math.max(360, width || 420));
});
function resize(width: number) {
  isExpanded.value = false;
  preferredWidth.value = Math.min(maxWidth.value, Math.max(360, Math.round(width)));
}
// Persist once on release instead of writing synchronously on every pointer move.
watch([preferredWidth, isResizing], ([width, dragging]) => {
  if (dragging) return;
  try {
    localStorage.setItem(widthKey, String(width));
  } catch {
    // Keep the in-memory preference if browser storage is unavailable.
  }
});
let dragOrigin = 0;
function startResize(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  dragOrigin = event.clientX + columnWidth.value;
  isResizing.value = true;
}
function toggle() {
  if (!isOpen.value) void open();
  else if (sheet.value?.canClose !== false) isOpen.value = false;
}
const restoreFocus = useOverlayFocus(isOpen, 'button[data-shell-trigger="ai"]');
watch(
  [isOpen, isDocked],
  ([visible, docked], [wasOpen]) => {
    if (!visible || !docked) isResizing.value = false;
    if (wasOpen && !visible && docked) restoreFocus();
  },
  { flush: 'post' },
);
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
defineExpose({ activity, open, toggle, columnWidth, isResizing });
</script>

<template>
  <div
    v-if="status?.enabled && hasOpened"
    class="relative col-start-3 row-start-1 min-h-0 min-w-0"
    :class="{ 'py-2': columnWidth }"
  >
    <div
      v-if="columnWidth"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      class="absolute inset-y-4 -left-2 z-10 w-1.5 cursor-col-resize touch-none rounded-full hover:bg-primary/30 focus-visible:bg-primary/50"
      :aria-label="t('shell.ai.resize')"
      :aria-valuemin="360"
      :aria-valuemax="maxWidth"
      :aria-valuenow="columnWidth"
      @pointerdown="startResize"
      @pointermove="isResizing && resize(dragOrigin - $event.clientX)"
      @lostpointercapture="isResizing = false"
      @keydown.left.prevent="resize(columnWidth + 24)"
      @keydown.right.prevent="resize(columnWidth - 24)"
      @keydown.home.prevent="resize(360)"
      @keydown.end.prevent="resize(maxWidth)"
      @dblclick="
        isExpanded = false;
        preferredWidth = 420;
      "
    />
    <AiAssistantSheet
      :docked="isDocked"
      :can-expand="isDocked && (isExpanded || columnWidth < expandedWidth)"
      v-model:expanded="isExpanded"
      ref="sheet"
      v-model:open="isOpen"
      :model="status.model"
      @close="!isOpen && restoreFocus()"
    />
  </div>
</template>
