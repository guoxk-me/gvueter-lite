<script setup lang="ts">
import { computed, nextTick, onMounted, useTemplateRef, watch } from 'vue';
import { ArrowUp, Eye, LoaderCircle, Square, Zap } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAppI18n } from '@/locales';

import type { useAiAssistant } from './use-ai-assistant';
const props = defineProps<{ assistant: ReturnType<typeof useAiAssistant> }>();
const { draft, mode, isBusy, phase, proposals, pending, start, stop } = props.assistant;
const { t } = useAppI18n();
const composer = useTemplateRef('composer');
const canSend = computed(() => !isBusy.value && !pending.value && !!draft.value.trim());
const canStop = computed(
  () => !!pending.value && !['loading', 'writing', 'stopping'].includes(phase.value),
);
const isCollapsedForPending = computed(
  () => !proposals.value.length && Boolean(pending.value) && !isBusy.value,
);

function textareaElement(): HTMLTextAreaElement | null {
  return composer.value?.querySelector('textarea') ?? null;
}
function resizeTextarea() {
  const el = textareaElement();
  // AI modified: native field sizing follows the dock animation. A fixed height would retain the initial narrow wrap.
  if (!el || CSS.supports('field-sizing', 'content')) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(160, Math.max(44, el.scrollHeight))}px`;
}
function focus() {
  textareaElement()?.focus({ preventScroll: true });
}
defineExpose({ focus });
onMounted(() => void nextTick(resizeTextarea));
watch([draft, proposals, isCollapsedForPending], () => void nextTick(resizeTextarea));

// AI modified: never send while selecting characters with an input method.
function keydown(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    if (canSend.value) void start();
  }
}
</script>
<template>
  <div
    ref="composer"
    class="relative mx-3 mb-3 shrink-0 rounded-2xl border border-border bg-card shadow-xs transition-colors focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/10"
  >
    <div
      v-if="proposals.length"
      class="flex h-11 items-center gap-2 px-3 text-xs text-muted-foreground"
      role="status"
    >
      <LoaderCircle
        v-if="phase === 'writing'"
        class="size-3.5 shrink-0 animate-spin text-primary"
        aria-hidden="true"
      />
      <span v-else class="size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
      <span class="truncate">{{
        t(phase === 'approval' ? 'shell.ai.waitReview' : 'shell.ai.' + phase)
      }}</span>
      <Button
        v-if="phase === 'approval'"
        class="ml-auto"
        size="sm"
        variant="ghost"
        @click="stop()"
        >{{ t('shell.ai.stop') }}</Button
      >
    </div>

    <div
      v-else-if="isCollapsedForPending"
      class="flex h-11 items-center justify-between gap-2 px-3 text-xs text-muted-foreground"
      role="status"
    >
      <span class="truncate">{{ t('shell.ai.pendingInputHint') }}</span>
      <Button
        size="sm"
        variant="ghost"
        class="h-7 shrink-0 px-2 text-xs text-muted-foreground hover:text-destructive"
        @click="stop()"
      >
        {{ t('shell.ai.abandon') }}
      </Button>
    </div>

    <div v-else class="max-h-[48dvh] overflow-y-auto p-1.5">
      <Textarea
        :model-value="draft"
        @update:model-value="draft = String($event)"
        :disabled="isBusy || !!pending"
        :placeholder="t('shell.ai.input')"
        :aria-label="t('shell.ai.input')"
        maxlength="6000"
        rows="1"
        class="max-h-40 min-h-[44px] resize-none overflow-y-auto border-none bg-transparent px-2 py-2 leading-5 shadow-none hover:bg-transparent focus-visible:ring-0 disabled:bg-transparent dark:bg-transparent dark:hover:bg-transparent dark:focus-visible:bg-transparent dark:disabled:bg-transparent"
        @keydown="keydown"
      />
    </div>

    <div
      v-if="!proposals.length && !isCollapsedForPending"
      class="flex items-center gap-0.5 px-1.5 pb-1.5"
    >
      <Select
        :model-value="mode"
        @update:model-value="mode = $event === 'read' ? 'read' : 'execute'"
        :disabled="isBusy || !!pending"
      >
        <SelectTrigger
          size="sm"
          class="rounded-full border-none bg-transparent px-2 text-xs text-muted-foreground dark:bg-transparent"
          :aria-label="t('shell.ai.mode')"
        >
          <Eye v-if="mode === 'read'" class="size-3.5" /><Zap
            v-else
            class="size-3.5 text-primary"
          />
          <!-- AI modified: translate immediately, even when the closed list still has its original labels. -->
          <SelectValue>{{ t(mode === 'read' ? 'shell.ai.read' : 'shell.ai.execute') }}</SelectValue>
        </SelectTrigger>
        <SelectContent
          position="popper"
          side="top"
          :collision-padding="8"
          class="shell-theme shell-popover"
        >
          <SelectItem value="read">{{ t('shell.ai.read') }}</SelectItem
          ><SelectItem value="execute">{{ t('shell.ai.execute') }}</SelectItem>
        </SelectContent>
      </Select>
      <span class="flex-1" />
      <kbd v-if="canSend" class="mr-1.5 hidden font-sans text-[11px] text-muted-foreground md:block"
        >Enter ↵</kbd
      >
      <Button
        v-if="isBusy"
        size="icon-sm"
        variant="secondary"
        :aria-label="t('shell.ai.stop')"
        :disabled="!canStop"
        @click="stop()"
        ><Square class="size-3 fill-current"
      /></Button>
      <Button
        v-else
        size="icon-sm"
        class="rounded-xl"
        :aria-label="t('shell.ai.send')"
        :disabled="!canSend"
        @click="start()"
        ><ArrowUp
      /></Button>
    </div>
  </div>
</template>
