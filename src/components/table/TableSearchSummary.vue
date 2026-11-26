<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { X } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { useAppI18n } from '@/locales';

export interface SearchConditionItem {
  name: string;
  label: string;
  fieldIndex: number;
  text: string;
}

defineProps<{
  conditions: readonly SearchConditionItem[];
  isPending: boolean;
  disabled: boolean;
}>();

const emit = defineEmits<{
  remove: [name: string, event: MouseEvent];
  clearAll: [event: MouseEvent];
}>();

const { t } = useAppI18n();
const summaryRef = useTemplateRef<HTMLElement>('summaryRef');
defineExpose({ focus: () => summaryRef.value?.focus() });
</script>

<template>
  <div
    ref="summaryRef"
    data-slot="table-search-summary"
    tabindex="-1"
    role="group"
    :aria-label="t('table.searchSummaryLabel')"
    class="flex flex-wrap items-center gap-2 text-xs focus-visible:outline-2 focus-visible:outline-ring"
  >
    <span class="text-muted-foreground">{{
      isPending ? t('table.activeFilters') : t('table.appliedFilters')
    }}</span>
    <Button
      v-for="condition in conditions"
      :key="condition.name"
      data-slot="table-search-chip"
      type="button"
      variant="ghost"
      class="h-auto max-w-full rounded-md bg-accent px-2.5 py-1 text-xs font-medium whitespace-normal text-left text-accent-foreground hover:bg-primary/15 hover:text-accent-foreground"
      :disabled="disabled"
      :aria-label="t('table.removeFilterLabel', { label: condition.label, text: condition.text })"
      @click="emit('remove', condition.name, $event)"
    >
      <span class="min-w-0 break-all">{{
        t('table.filterChip', { label: condition.label, text: condition.text })
      }}</span
      ><X class="size-3 shrink-0 opacity-70" aria-hidden="true" />
    </Button>
    <Button
      v-if="conditions.length >= 2"
      data-slot="table-search-clear-all"
      type="button"
      variant="ghost"
      class="h-auto rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
      :disabled="disabled"
      @click="emit('clearAll', $event)"
      >{{ t('table.clearAllFilters') }}</Button
    >
  </div>
</template>
