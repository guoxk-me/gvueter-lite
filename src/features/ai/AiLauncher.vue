<script setup lang="ts">
import { computed, useId } from 'vue';
import { Sparkles } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAppI18n } from '@/locales';
import type { AiActivity } from './use-ai-assistant';

const props = defineProps<{ activity: AiActivity; sidebar?: boolean; collapsed?: boolean }>();
const emit = defineEmits<{ open: [] }>();
const { t } = useAppI18n();
const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
const shortcut = isMac ? '⌘ J' : 'Ctrl J';
const gradient = 'ai-sparkles-' + useId();
// AI modified: keep the same task signal on the toolbar, collapsed rail and phone menu.
const description = computed(() => {
  if (props.activity === 'approval') return t('shell.ai.awaitingApproval');
  if (props.activity === 'running') return t('shell.ai.running');
});
</script>

<template>
  <Tooltip :disabled="sidebar && !collapsed && !description">
    <TooltipTrigger as-child>
      <Button
        variant="ghost"
        :size="sidebar ? 'default' : 'icon'"
        :data-shell-trigger="sidebar ? 'ai-sidebar' : 'ai'"
        :data-ai-activity="activity"
        :aria-label="t('shell.ai.title')"
        :aria-description="description"
        :aria-keyshortcuts="isMac ? 'Meta+J' : 'Control+J'"
        aria-haspopup="dialog"
        :class="
          sidebar
            ? 'shell-menu-row flex justify-start gap-3 overflow-hidden rounded-lg text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground'
            : 'size-10 rounded-lg text-primary hover:bg-accent hover:text-accent-foreground md:size-9'
        "
        @click="emit('open')"
      >
        <span class="relative shrink-0 text-primary">
          <Sparkles
            aria-hidden="true"
            :class="sidebar ? 'size-4.5' : 'size-4'"
            :stroke-width="1.9"
            :stroke="'url(#' + gradient + ')'"
          >
            <defs>
              <linearGradient
                :id="gradient"
                gradientUnits="userSpaceOnUse"
                x1="3"
                y1="2"
                x2="20"
                y2="22"
              >
                <stop stop-color="currentColor" />
                <stop offset="1" stop-color="color-mix(in oklch, currentColor 68%, #4ba4f5)" />
              </linearGradient>
            </defs>
          </Sparkles>
          <span
            v-if="activity !== 'idle'"
            aria-hidden="true"
            class="absolute -right-1 -bottom-0.5 size-2 rounded-full ring-2"
            :class="[
              sidebar ? 'ring-sidebar' : 'ring-card',
              activity === 'approval'
                ? 'bg-amber-500 dark:bg-amber-400'
                : 'bg-primary motion-safe:animate-pulse',
            ]"
          />
        </span>
        <template v-if="sidebar">
          <span class="shell-menu-label" aria-hidden="true">{{ t('shell.ai.title') }}</span>
          <kbd
            aria-hidden="true"
            class="shell-menu-label ml-auto hidden font-sans text-xs font-normal text-muted-foreground/80 md:block"
            >{{ shortcut }}</kbd
          >
        </template>
      </Button>
    </TooltipTrigger>
    <TooltipContent
      v-if="!sidebar || collapsed || description"
      :side="sidebar ? 'right' : 'bottom'"
      :side-offset="sidebar ? 12 : 8"
      class="shell-theme shell-popover"
    >
      {{ t('shell.ai.title') }} · {{ description ?? shortcut }}
    </TooltipContent>
  </Tooltip>
</template>
