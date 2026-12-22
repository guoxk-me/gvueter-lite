<script setup lang="ts">
import { ChevronDown, History, Maximize2, Minimize2, Sparkles, SquarePen, X } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAppI18n } from '@/locales';
import type { useAiAssistant } from './use-ai-assistant';
import AiIconButton from './AiIconButton.vue';

const props = defineProps<{
  assistant: ReturnType<typeof useAiAssistant>;
  model: string;
  canClose: boolean;
  canExpand: boolean;
}>();
const expanded = defineModel<boolean>('expanded', { required: true });
const emit = defineEmits<{ history: []; create: []; close: [] }>();
const { t } = useAppI18n();
const { conversation, isBusy } = props.assistant;
</script>
<template>
  <header class="flex h-12 shrink-0 items-center gap-0.5 border-b border-border/60 px-2">
    <Tooltip>
      <TooltipTrigger as-child>
        <span class="flex min-w-0 flex-1">
          <Button
            variant="ghost"
            class="min-w-0 flex-1 justify-start gap-1.5 px-2 text-[13px]"
            :aria-label="t('shell.ai.conversations')"
            :disabled="isBusy"
            @click="emit('history')"
          >
            <Sparkles class="text-primary" /><span class="truncate">{{
              conversation?.title || t('shell.ai.newChat')
            }}</span
            ><ChevronDown class="size-3 text-muted-foreground" />
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent class="shell-theme shell-popover">{{
        isBusy ? t('shell.ai.busySwitchHint') : model
      }}</TooltipContent>
    </Tooltip>
    <AiIconButton
      :label="t('shell.ai.newChat')"
      :tooltip="isBusy ? t('shell.ai.busySwitchHint') : undefined"
      :disabled="isBusy"
      @click="emit('create')"
      ><SquarePen
    /></AiIconButton>
    <AiIconButton
      :label="t('shell.ai.historyPanel')"
      :tooltip="isBusy ? t('shell.ai.busySwitchHint') : undefined"
      :disabled="isBusy"
      @click="emit('history')"
      ><History
    /></AiIconButton>
    <AiIconButton
      v-if="canExpand"
      :label="t(expanded ? 'shell.ai.restore' : 'shell.ai.widen')"
      :aria-pressed="expanded"
      @click="expanded = !expanded"
    >
      <Minimize2 v-if="expanded" /><Maximize2 v-else />
    </AiIconButton>
    <AiIconButton v-if="canClose" :label="t('common.close')" @click="emit('close')"
      ><X
    /></AiIconButton>
  </header>
</template>
