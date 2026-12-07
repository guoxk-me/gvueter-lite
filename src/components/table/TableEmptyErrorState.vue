<script setup lang="ts">
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';

defineProps<{
  hasError: boolean;
  isRetrying: boolean;
  errorRole?: 'alert' | 'status';
  isFetching: boolean;
  hasAppliedSearch: boolean;
}>();
const emit = defineEmits<{ retry: [event: MouseEvent]; reset: [] }>();
const { t } = useAppI18n();
</script>

<template>
  <div
    data-slot="table-state"
    class="flex min-h-40 flex-col items-center justify-center gap-3 px-4 py-6 text-center text-sm text-muted-foreground"
  >
    <template v-if="hasError || isRetrying">
      <!-- AI modified: operational screens can announce failed reads immediately. -->
      <p :role="isRetrying ? 'status' : (errorRole ?? 'status')">
        {{ isRetrying ? t('table.retryingList') : t('table.loadFailed') }}
      </p>
      <Button variant="outline" :disabled="isFetching" @click="emit('retry', $event)">{{
        isRetrying ? t('table.retrying') : t('common.retry')
      }}</Button>
      <slot name="error-actions" />
    </template>
    <slot v-else-if="$slots.empty" name="empty" />
    <template v-else>
      <p role="status">{{ t('table.empty') }}</p>
      <Button v-if="hasAppliedSearch" variant="outline" @click="emit('reset')">{{
        t('table.resetFilters')
      }}</Button>
    </template>
  </div>
</template>
