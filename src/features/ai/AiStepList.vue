<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  LoaderCircle,
  X,
} from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useAppI18n } from '@/locales';
import type { AiRun, AiStep } from '@/api/ai';
import { formatToolLabel, stepStatusTextClass } from './tool-labels';

const props = defineProps<{
  steps: AiStep[];
  runStatus: AiRun['status'];
  active?: boolean;
  waitingApproval?: boolean;
}>();

const { t } = useAppI18n();

const hasIssue = computed(() =>
  props.steps.some((step) => step.status === 'failed' || step.status === 'rejected'),
);
const doneCount = computed(
  () =>
    props.steps.filter(
      (step) =>
        Boolean(step.finishedAt) || ['succeeded', 'failed', 'rejected'].includes(step.status),
    ).length,
);

// AI modified: a finished lookup should settle before the answer starts streaming.
const isRunning = computed(
  () =>
    doneCount.value < props.steps.length &&
    (Boolean(props.active) || props.runStatus === 'running' || props.runStatus === 'waiting'),
);
const isActivelySpinning = computed(() => isRunning.value && !props.waitingApproval);
const completedTools = computed(() =>
  [...new Set(props.steps.map((step) => formatToolLabel(step.toolName, t)))]
    .slice(0, 2)
    .join(' · '),
);
const isOpen = ref(isRunning.value || hasIssue.value || props.runStatus === 'interrupted');

watch(
  () => [isRunning.value, props.runStatus, hasIssue.value] as const,
  ([running, status, issue]) => {
    if (running || issue || status === 'interrupted') {
      isOpen.value = true;
    } else if (status === 'completed' || doneCount.value === props.steps.length) {
      isOpen.value = false;
    }
  },
);
</script>

<template>
  <Collapsible v-model:open="isOpen" class="min-w-0" :aria-label="t('shell.ai.details')">
    <CollapsibleTrigger as-child>
      <Button
        variant="ghost"
        type="button"
        class="flex h-auto min-h-7 max-w-full items-center justify-start gap-2 px-1 py-1 text-left text-xs font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground"
      >
        <span class="flex min-w-0 items-center gap-2">
          <LoaderCircle
            v-if="isActivelySpinning"
            class="size-3.5 shrink-0 animate-spin text-primary"
            aria-hidden="true"
          />
          <Clock
            v-else-if="waitingApproval"
            class="size-3.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <AlertCircle
            v-else-if="hasIssue"
            class="size-3.5 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <CheckCircle2
            v-else-if="doneCount === steps.length && steps.length > 0"
            class="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          <Circle v-else class="size-3 shrink-0" aria-hidden="true" />
          <span class="truncate">
            {{
              isRunning
                ? t('shell.ai.stepsRunning', { done: doneCount, total: steps.length })
                : t('shell.ai.stepsSummary', { done: doneCount, total: steps.length })
            }}
            <span aria-hidden="true" v-if="!isOpen && completedTools" class="font-normal">
              · {{ completedTools }}</span
            >
          </span>
        </span>
        <ChevronDown
          class="size-3.5 shrink-0 transition-transform duration-150"
          :class="isOpen ? 'rotate-180' : ''"
          aria-hidden="true"
        />
      </Button>
    </CollapsibleTrigger>

    <CollapsibleContent>
      <ul class="ml-2.5 space-y-2 border-l border-border/70 py-1.5 pr-1 pl-3 text-xs">
        <li v-for="step in steps" :key="step.callId" class="flex items-center gap-2">
          <Check
            v-if="step.status === 'succeeded'"
            class="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          <X
            v-else-if="step.status === 'failed' || step.status === 'rejected'"
            class="size-3.5 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <LoaderCircle
            v-else-if="isActivelySpinning"
            class="size-3.5 shrink-0 animate-spin text-primary"
            aria-hidden="true"
          />
          <Clock
            v-else-if="waitingApproval && step.status === 'pending'"
            class="size-3.5 shrink-0 text-primary/70"
            aria-hidden="true"
          />
          <Circle v-else class="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span class="min-w-0 flex-1 truncate text-foreground/90">
            {{ formatToolLabel(step.toolName, t) }}
          </span>
          <span class="shrink-0 text-[11px]" :class="stepStatusTextClass(step.status)">
            {{ t('shell.ai.' + step.status) }}
          </span>
        </li>
      </ul>
    </CollapsibleContent>
  </Collapsible>
</template>
