<script setup lang="ts" generic="T extends object">
import { computed, onScopeDispose, shallowRef } from 'vue';
import { Download } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAppI18n } from '@/locales';
import { downloadTableCsv, downloadTableWorkbook } from './table-csv';
import type { DataTableColumn } from './types';

const props = defineProps<{
  tableId: string;
  columns: readonly DataTableColumn<T>[];
  records: readonly T[];
  selected: readonly T[];
  selectable: boolean;
  paginated: boolean;
  total: number;
  disabled: boolean;
  readAll: (
    signal: AbortSignal,
    onProgress?: (progress: {
      loaded: number;
      total: number;
      page: number;
      pageCount: number;
    }) => void,
  ) => Promise<readonly T[]>;
}>();
const { t } = useAppI18n();
const fileType = shallowRef<'csv' | 'xlsx'>('csv');
const isOpen = shallowRef(false);
const isExporting = shallowRef(false);
const exportProgress = shallowRef<{
  loaded: number;
  total: number;
  page: number;
  pageCount: number;
} | null>(null);
const error = shallowRef('');
let active: AbortController | undefined;
const hasFields = computed(() =>
  props.columns.some((column) => column.field || column.read || column.exportValue),
);
function cancel() {
  active?.abort();
  active = undefined;
  isExporting.value = false;
  exportProgress.value = null;
  error.value = '';
}
onScopeDispose(cancel);
async function exportRows(scope: 'current' | 'selected' | 'all') {
  if (props.disabled || isExporting.value) return;
  const run = new AbortController();
  active = run;
  isExporting.value = true;
  exportProgress.value = null;
  error.value = '';
  const columns = [...props.columns];
  const scopeLabel =
    scope === 'selected'
      ? t('table.export.selectedRows')
      : scope === 'all'
        ? t('table.export.allResultsFilename')
        : t('table.export.currentPage');
  try {
    const records =
      scope === 'selected'
        ? props.selected
        : scope === 'all' && props.paginated
          ? await props.readAll(run.signal, (progress) => {
              if (!run.signal.aborted) exportProgress.value = progress;
            })
          : props.records;
    if (run.signal.aborted) return;
    const filename = `${props.tableId}-${scopeLabel}`;
    if (fileType.value === 'xlsx')
      await downloadTableWorkbook(filename, columns, records, run.signal);
    else downloadTableCsv(filename, columns, records);
    if (run.signal.aborted) return;
    isOpen.value = false;
  } catch (cause) {
    if (!run.signal.aborted)
      error.value = cause instanceof Error ? cause.message : t('table.export.failed');
  } finally {
    if (active === run) {
      active = undefined;
      isExporting.value = false;
      exportProgress.value = null;
    }
  }
}
</script>

<template>
  <Popover
    v-model:open="isOpen"
    @update:open="
      (open) => {
        if (!open) cancel();
      }
    "
  >
    <PopoverTrigger as-child
      ><Button
        variant="ghost"
        class="size-11 gap-1.5 rounded-md text-xs font-medium text-foreground/80 hover:bg-card hover:text-foreground hover:shadow-2xs aria-expanded:bg-card aria-expanded:text-foreground aria-expanded:shadow-2xs md:h-7 md:w-auto md:px-2.5"
        :aria-label="t('table.export.buttonLabel')"
        :title="t('table.export.buttonLabel')"
        :disabled="disabled || !hasFields || !records.length"
        ><Download class="size-3.5" aria-hidden="true" /><span class="hidden md:inline">{{
          t('table.export.buttonText')
        }}</span></Button
      ></PopoverTrigger
    >
    <PopoverContent
      align="end"
      class="w-56"
      :aria-label="t('table.export.buttonLabel')"
      :collision-padding="8"
    >
      <p class="px-2 font-medium">{{ t('table.export.title') }}</p>
      <div class="flex gap-1 px-2" role="group" :aria-label="t('table.export.fileType')">
        <Button
          v-for="type in ['csv', 'xlsx'] as const"
          :key="type"
          size="sm"
          :variant="fileType === type ? 'secondary' : 'ghost'"
          :aria-pressed="fileType === type"
          :disabled="isExporting"
          @click="fileType = type"
          >{{ type === 'csv' ? 'CSV' : 'Excel (.xlsx)' }}</Button
        >
      </div>
      <Button
        v-if="paginated"
        variant="ghost"
        class="min-h-11 justify-between md:min-h-8"
        :disabled="isExporting"
        @click="exportRows('current')"
        >{{ t('table.export.currentPage')
        }}<span>{{ t('table.export.rowCount', { count: records.length }) }}</span></Button
      >
      <Button
        v-if="selectable"
        variant="ghost"
        class="min-h-11 justify-between md:min-h-8"
        :disabled="!selected.length || isExporting"
        @click="exportRows('selected')"
        >{{ t('table.export.selectedRows')
        }}<span>{{ t('table.export.rowCount', { count: selected.length }) }}</span></Button
      >
      <Button
        variant="ghost"
        class="min-h-11 justify-between md:min-h-8"
        :disabled="isExporting"
        @click="exportRows('all')"
        >{{ t('table.export.allResults')
        }}<span>{{
          t('table.export.rowCount', { count: paginated ? total : records.length })
        }}</span></Button
      >
      <div v-if="isExporting" class="flex items-center justify-between gap-2 px-2 pt-1 text-xs">
        <p role="status" class="text-muted-foreground">
          {{
            exportProgress
              ? t('table.export.progress', exportProgress)
              : t('table.export.preparing')
          }}
        </p>
        <Button type="button" variant="ghost" size="sm" class="h-6 px-1.5 text-xs" @click="cancel">
          {{ t('common.cancel') }}
        </Button>
      </div>
      <p v-if="error" role="alert" class="px-2 text-destructive">{{ error }}</p>
    </PopoverContent>
  </Popover>
</template>
