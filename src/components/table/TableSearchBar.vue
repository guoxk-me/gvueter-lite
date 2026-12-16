<script setup lang="ts" generic="S extends object">
import { SchemaForm, type FormField, type FormHandle, type SubmitValues } from '@/components/form';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronUp } from '@lucide/vue';
import { useAppI18n } from '@/locales';
import type { TableCommandOutcome } from './types';

defineProps<{
  searchFields: readonly FormField<S>[];
  defaults: S;
  applySearch: (search: SubmitValues<S, readonly FormField<S>[]>) => Promise<TableCommandOutcome>;
  canCollapseSearch: boolean;
  effectiveCollapsedCount: number;
  hiddenAppliedSearchCount: number;
  hasHiddenDraft: (names: readonly string[]) => boolean;
}>();
const emit = defineEmits<{
  reset: [];
  validationFailed: [name?: string];
  form: [handle: FormHandle | null];
}>();
const isSearchCollapsed = defineModel<boolean>('collapsed', { required: true });
const { t } = useAppI18n();
</script>

<template>
  <SchemaForm
    class="table-search"
    :data-filter-count="searchFields.length"
    :class="canCollapseSearch && isSearchCollapsed && 'table-search-collapsed'"
    :ref="(instance: unknown) => emit('form', instance as FormHandle | null)"
    :initial-values="defaults"
    :fields="searchFields"
    :submit="applySearch"
    :protect-reset="false"
    :collapsed-count="canCollapseSearch ? effectiveCollapsedCount : undefined"
    default-clearable
    @validation-failed="emit('validationFailed', $event)"
  >
    <template #actions="{ isSubmitting, isDirty, dirtyFieldNames }"
      ><div data-slot="table-search-actions" class="table-search-actions">
        <Button
          type="submit"
          class="shadow-[0_1px_2px_rgba(109,90,236,0.22)]"
          :data-dirty="isDirty || undefined"
          :title="isDirty ? t('table.pendingFilterChanges') : undefined"
          :disabled="isSubmitting"
          >{{ t('table.search')
          }}<span
            v-if="isDirty"
            data-slot="search-dirty-indicator"
            aria-hidden="true"
            class="ml-1 inline-block size-1.5 rounded-full bg-primary-foreground/90"
          /> </Button
        ><Button type="button" variant="outline" :disabled="isSubmitting" @click="emit('reset')">{{
          t('table.reset')
        }}</Button
        ><Button
          v-if="canCollapseSearch"
          data-slot="table-search-collapse-toggle"
          type="button"
          variant="ghost"
          class="gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          :aria-expanded="!isSearchCollapsed"
          @click="isSearchCollapsed = !isSearchCollapsed"
        >
          {{
            isSearchCollapsed
              ? hiddenAppliedSearchCount > 0
                ? t('table.expandWithCount', { count: hiddenAppliedSearchCount })
                : hasHiddenDraft(dirtyFieldNames)
                  ? t('table.expandWithDraft')
                  : t('table.expand')
              : t('table.collapse')
          }}<component
            :is="isSearchCollapsed ? ChevronDown : ChevronUp"
            class="size-3.5"
            aria-hidden="true"
          /> </Button
        ><slot name="search-actions" />
      </div>
      <!-- AI modified: draft edits stay silent until the user submits the query. -->
    </template>
  </SchemaForm>
</template>
<style scoped>
/* AI modified: query layouts use compact inline-prefix fields matching the Soft Inset prototype. */
.table-search {
  container-type: inline-size;
}
.table-search :deep([data-slot='field-group']) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
  gap: 10px 12px;
}
.table-search :deep([data-slot='field']) {
  min-width: 0;
  position: relative;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 8px;
  border-radius: 9px;
  background: color-mix(in srgb, var(--secondary) 88%, transparent);
  padding-inline: 12px 4px;
  transition:
    background-color 150ms ease,
    box-shadow 150ms ease;
}
/* AI modified: place collapsed-field hiding after the base flex rule with higher specificity so collapsed filters stay hidden. */
.table-search.table-search-collapsed :deep([data-slot='field'][data-collapsed-field='true']) {
  display: none;
}
.table-search :deep([data-slot='field']:hover) {
  background: var(--secondary);
}
.table-search :deep([data-slot='field']:focus-within) {
  background: var(--card);
  box-shadow:
    inset 0 0 0 1px color-mix(in srgb, var(--primary) 45%, transparent),
    0 0 0 3px color-mix(in srgb, var(--ring) 22%, transparent);
}
.table-search :deep([data-slot='field']:has([data-slot='field-switch-control']):focus-within) {
  background: var(--secondary);
  box-shadow: none;
}
.table-search :deep([data-slot='field-label']) {
  width: auto;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--muted-foreground);
  white-space: nowrap;
  user-select: none;
}
.table-search :deep([data-slot='field-label']::after) {
  content: '';
  display: inline-block;
  width: 1px;
  height: 12px;
  background: color-mix(in srgb, var(--foreground) 12%, transparent);
}
.table-search :deep([data-slot='field']:has([data-slot='field-switch-control'])) {
  width: fit-content;
  max-width: 100%;
  padding-right: 10px;
}
.table-search
  :deep(
    [data-slot='field']:has([data-slot='field-switch-control']) [data-slot='field-label']::after
  ) {
  display: none;
}
.table-search :deep([data-slot='field'] > :not([data-slot='field-label'])) {
  flex: 1 1 0%;
  min-width: 0;
}
.table-search :deep(input),
.table-search :deep([data-slot='select-trigger']),
.table-search :deep([data-date-trigger]),
.table-search :deep([data-datetime-trigger]),
.table-search :deep([data-slot='time-field']) {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
  padding-inline: 2px 6px;
}
.table-search :deep([data-slot='field']:has([data-filter-kind='date-range'])) {
  padding-inline: 8px 2px;
  gap: 4px;
}
.table-search :deep(button[data-slot='field-clear']) {
  min-height: 24px;
}
.table-search
  :deep([data-slot='field']:has([data-filter-kind='date-range']) [data-slot='field-label']) {
  gap: 5px;
}
/* AI modified: center compact switches in the same control row as inputs and actions. */
.table-search :deep([data-slot='field-switch-control']) {
  flex: 0 0 auto;
  min-height: 44px;
  justify-content: flex-end;
  padding-left: 4px;
}
@media (min-width: 768px) {
  .table-search :deep([data-slot='field-switch-control']) {
    min-height: 34px;
  }
}
.table-search-actions {
  grid-column: 1 / -1;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.table-search-actions > :deep(button) {
  flex: 1;
}
/* AI modified: leave space for translated hints while keeping the label visible on phones. */
@container (max-width: 340px) {
  .table-search :deep([data-slot='field']:has([data-slot='field-input-wrap'])) {
    padding-inline: 8px 2px;
    gap: 4px;
  }
  .table-search
    :deep([data-slot='field']:has([data-slot='field-input-wrap']) [data-slot='field-label']) {
    gap: 4px;
  }
}
/* AI modified: short filters can use spare columns without squeezing the action buttons. */
@container (min-width: 520px) {
  .table-search :deep([data-slot='field-group']) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .table-search[data-filter-count='1'] :deep([data-slot='field-group']) {
    grid-template-columns: minmax(0, 360px) 1fr max-content;
  }
  .table-search-actions {
    grid-column: auto / -1;
    justify-content: flex-end;
  }
  .table-search-actions > :deep(button) {
    flex: none;
  }
}
@container (min-width: 780px) {
  .table-search :deep([data-slot='field-group']) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .table-search[data-filter-count='2'] :deep([data-slot='field-group']) {
    grid-template-columns: minmax(0, 360px) minmax(0, 280px) 1fr max-content;
  }
}
@container (min-width: 1040px) {
  .table-search :deep([data-slot='field-group']) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .table-search[data-filter-count='3'] :deep([data-slot='field-group']) {
    grid-template-columns: minmax(0, 360px) repeat(2, minmax(0, 280px)) 1fr max-content;
  }
  .table-search[data-filter-count='4']:not(.table-search-collapsed)
    :deep(
      [data-slot='field-group']:has(
        [data-slot='field']:nth-child(4) [data-slot='field-switch-control']
      )
    ) {
    grid-template-columns: minmax(0, 1.3fr) repeat(2, minmax(0, 1fr)) auto auto;
  }
}
/* AI modified: four full controls need their own row until there is room for the actions too. */
@container (min-width: 1240px) {
  .table-search[data-filter-count='4']:not(.table-search-collapsed)
    :deep([data-slot='field-group']) {
    grid-template-columns: repeat(4, minmax(0, 1fr)) auto;
  }
}
</style>
