<script setup lang="ts">
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useAppI18n } from '@/locales';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  docked: boolean;
  open: boolean;
  canClose: boolean;
  history: boolean;
}>();
const emit = defineEmits<{ dismiss: []; closed: []; back: []; focus: [] }>();
const { t } = useAppI18n();
function escape(event: KeyboardEvent) {
  if (props.history) {
    event.preventDefault();
    emit('back');
  } else if (!props.canClose) event.preventDefault();
}
</script>
<template>
  <!-- AI modified: only the narrow-screen sheet should lock scrolling and trap focus. -->
  <aside
    v-if="docked"
    v-show="open"
    v-bind="$attrs"
    data-ai-panel
    :aria-label="t('shell.ai.title')"
    class="relative flex h-full w-[calc(100%-0.625rem)] min-w-0 flex-col overflow-hidden rounded-2xl bg-card shadow-[var(--shell-shadow-card)] dark:border dark:border-border/70"
  >
    <slot v-if="open" />
  </aside>
  <Sheet v-else :open="open" @update:open="!$event && canClose && emit('dismiss')">
    <SheetContent
      data-ai-panel
      v-bind="$attrs"
      overlay-class="shell-overlay"
      :show-close-button="false"
      class="shell-theme shell-drawer gap-0 overflow-hidden bg-card p-0 shadow-[var(--shell-shadow-popover)] sm:max-w-[520px]"
      @open-auto-focus.prevent="emit('focus')"
      @close-auto-focus.prevent="emit('closed')"
      @escape-key-down="escape"
      @interact-outside="!canClose && $event.preventDefault()"
    >
      <SheetTitle class="sr-only">{{ t('shell.ai.title') }}</SheetTitle>
      <SheetDescription class="sr-only">{{ t('shell.ai.hint') }}</SheetDescription>
      <slot />
    </SheetContent>
  </Sheet>
</template>
