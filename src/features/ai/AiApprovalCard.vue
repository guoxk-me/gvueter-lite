<script setup lang="ts">
import { FilePenLine, LoaderCircle, ShieldCheck } from '@lucide/vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAppI18n } from '@/locales';
import type { Decision, Proposal } from './tool-execution';
import { formatToolLabel } from './tool-labels';

const { t } = useAppI18n();
defineProps<{ changes: Proposal[]; busy: boolean }>();
const emit = defineEmits<{ decide: [decision: Decision] }>();
// AI modified: retain unsent approval feedback when switching between dock and drawer.
const isEditing = defineModel<boolean>('editing', { required: true });
const reason = defineModel<string>('reason', { required: true });

function previewLines(preview: string): string[] {
  return preview.split('\n');
}
</script>

<template>
  <section
    class="overflow-hidden rounded-xl border border-primary/30 bg-card shadow-[var(--shell-shadow-card)]"
  >
    <div
      class="flex items-center justify-between gap-2 border-b border-primary/15 bg-primary/6 px-4 py-2.5"
    >
      <h3 class="flex items-center gap-2 text-sm font-semibold text-foreground">
        <ShieldCheck class="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span>{{ t('shell.ai.approval') }}</span>
      </h3>
      <Badge variant="secondary" class="border border-primary/15 bg-card/80 text-primary">
        {{ t('shell.ai.approvalCount', { count: changes.length }) }}
      </Badge>
    </div>

    <div class="space-y-2.5 p-3.5">
      <p class="text-xs text-muted-foreground">{{ t('shell.ai.draftHint') }}</p>
      <div
        v-for="(change, index) in changes"
        :key="index"
        class="rounded-lg border border-border/70 bg-muted/35 p-3"
      >
        <div class="flex items-center gap-2 text-xs font-semibold text-foreground">
          <span
            class="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/12 text-[11px] font-semibold text-primary"
          >
            {{ index + 1 }}
          </span>
          <FilePenLine class="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>{{ formatToolLabel(change.toolName, t) }}</span>
        </div>

        <ul class="mt-2 space-y-1.5 text-xs leading-5 text-foreground/90">
          <li
            v-for="(line, lineIndex) in previewLines(change.preview)"
            :key="lineIndex"
            class="rounded-md bg-card/80 px-2.5 py-1.5 [overflow-wrap:anywhere]"
          >
            {{ line }}
          </li>
        </ul>
      </div>

      <div v-if="isEditing" class="space-y-1.5 pt-1">
        <p class="text-xs text-muted-foreground">{{ t('shell.ai.editHint') }}</p>
        <Textarea
          :model-value="reason"
          @update:model-value="reason = String($event)"
          class="min-h-20 bg-background text-sm"
          :placeholder="t('shell.ai.reason')"
          maxlength="800"
        />
      </div>
    </div>

    <div
      class="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 bg-muted/20 px-4 py-2.5"
    >
      <template v-if="isEditing">
        <Button variant="ghost" size="sm" @click="isEditing = false">
          {{ t('shell.ai.back') }}
        </Button>
        <Button
          size="sm"
          :disabled="!reason.trim() || busy"
          @click="emit('decide', { approved: false, reason: reason.trim() })"
        >
          {{ t('shell.ai.revise') }}
        </Button>
      </template>
      <template v-else>
        <Button
          variant="ghost"
          size="sm"
          class="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          :disabled="busy"
          @click="emit('decide', { approved: false, reason: '' })"
        >
          {{ t('shell.ai.reject') }}
        </Button>
        <Button variant="outline" size="sm" :disabled="busy" @click="isEditing = true">
          {{ t('shell.ai.edit') }}
        </Button>
        <Button size="sm" :disabled="busy" @click="emit('decide', { approved: true })">
          <LoaderCircle v-if="busy" class="animate-spin" aria-hidden="true" />
          {{ busy ? t('shell.ai.writing') : t('shell.ai.approve') }}
        </Button>
      </template>
    </div>
  </section>
</template>
