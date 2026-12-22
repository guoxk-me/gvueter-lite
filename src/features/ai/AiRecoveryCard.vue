<script setup lang="ts">
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';
import type { useAiAssistant } from './use-ai-assistant';
const props = defineProps<{ assistant: ReturnType<typeof useAiAssistant> }>();
const emit = defineEmits<{ revise: [] }>();
const { pending, error, recovery, draft, retry, stop } = props.assistant;
const { t } = useAppI18n();
</script>
<template>
  <!-- AI modified: separate loading a lost receipt from retrying unfinished business steps. -->
  <div
    class="space-y-2 rounded-xl border bg-muted/30 p-3 text-xs leading-5 wrap-anywhere"
    :role="error ? 'alert' : 'status'"
  >
    <p v-if="error" class="text-destructive">{{ error }}</p>
    <p v-if="pending">
      {{
        t('shell.ai.resumeProgress', {
          count: pending.steps.filter((step) => step.finishedAt).length,
        })
      }}
    </p>
    <div class="flex flex-wrap gap-2">
      <Button
        v-if="error && recovery === 'revise' && pending"
        size="sm"
        variant="outline"
        @click="emit('revise')"
        >{{ t('shell.ai.editResend') }}</Button
      >
      <Button
        v-else-if="recovery === 'reload' || (recovery === 'retry' && (pending || draft.trim()))"
        size="sm"
        variant="outline"
        @click="retry"
      >
        {{ t(pending && recovery !== 'reload' ? 'shell.ai.resume' : 'shell.ai.retry') }}
      </Button>
      <Button v-if="pending" size="sm" variant="ghost" @click="stop()">{{
        t('shell.ai.stop')
      }}</Button>
    </div>
  </div>
</template>
