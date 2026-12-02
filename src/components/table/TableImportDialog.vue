<script setup lang="ts" generic="T extends Record<string, unknown>">
import { computed, ref, shallowRef, watch } from 'vue';
import { LoaderCircle } from '@lucide/vue';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FileUploadTrigger } from '@/components/ui/file-upload';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { useAppI18n } from '@/locales';
import { useTabModal } from '@/composables/use-tab-lifecycle';
import type { BatchReport, ImportColumn } from '@/types/table-import';
import { readImportFile, inspectRows, downloadRows, type ImportPreview } from './table-import';
const props = defineProps<{
  columns: ImportColumn[];
  schema: z.ZodType<T>;
  uniqueKey: string;
  onImport: (rows: (T & { rowNumber: number })[]) => Promise<BatchReport>;
}>();
const emit = defineEmits<{ imported: [] }>();
const { t, locale } = useAppI18n();
const open = ref(false);
useTabModal(open);
const preview = shallowRef<ImportPreview<T>[]>([]);
const report = shallowRef<BatchReport>();
const busy = ref(false);
const isDownloading = ref(false);
const message = ref('');
const filename = ref('');
const filter = ref('all');
const extension = ref<'csv' | 'xlsx'>('xlsx');
const valid = computed(() =>
  preview.value.flatMap((row) => (row.record ? [{ ...row.record, rowNumber: row.rowNumber }] : [])),
);
const errors = computed(
  () => new Map(report.value?.errors.map((error) => [error.rowNumber, error])),
);
const hasError = (row: ImportPreview<T>) => !row.record || errors.value.has(row.rowNumber);
const invalid = computed(() => preview.value.filter(hasError));
const shown = computed(() => (filter.value === 'errors' ? invalid.value : preview.value));
const title = (column: ImportColumn) => (locale.value === 'zh-CN' ? column.label : column.english);
function rowError(row: ImportPreview<T>) {
  return [...Object.values(row.issues), errors.value.get(row.rowNumber)?.message]
    .filter(Boolean)
    .join(' · ');
}
// AI modified: reset on entry so the last preview remains visible throughout dismissal.
watch(open, (isOpen) => {
  if (!isOpen) return;
  preview.value = [];
  report.value = undefined;
  message.value = '';
  filename.value = '';
  filter.value = 'all';
});
async function selectFile(files: File[]) {
  const file = files[0];
  if (!file || busy.value || isDownloading.value) return;
  busy.value = true;
  message.value = '';
  report.value = undefined;
  preview.value = [];
  filename.value = file.name;
  try {
    preview.value = inspectRows(
      await readImportFile(file),
      props.columns,
      props.schema,
      props.uniqueKey,
    );
  } catch (error) {
    message.value = error instanceof Error ? error.message : t('imports.format');
  } finally {
    busy.value = false;
  }
}
async function download(errorsOnly: boolean) {
  if (isDownloading.value || busy.value) return;
  isDownloading.value = true;
  try {
    const headers = props.columns.map(title);
    const rows: string[][] = [];
    if (errorsOnly) {
      headers.push(t('imports.error'));
      for (const row of invalid.value)
        rows.push([...props.columns.map((c) => row.cells[c.key] ?? ''), rowError(row)]);
    }
    await downloadRows(
      t(errorsOnly ? 'imports.errorReport' : 'imports.template'),
      headers,
      rows,
      extension.value,
    );
  } catch (error) {
    message.value = error instanceof Error ? error.message : t('imports.format');
  } finally {
    isDownloading.value = false;
  }
}
async function submit() {
  if (busy.value || isDownloading.value || report.value || !valid.value.length) return;
  busy.value = true;
  message.value = '';
  try {
    report.value = await props.onImport(valid.value);
    if (report.value.created) emit('imported');
  } catch (error) {
    message.value = error instanceof Error ? error.message : t('imports.failed');
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <Button size="sm" variant="outline" @click="open = true">{{ t('imports.title') }}</Button>
  <Dialog
    :open="open"
    @update:open="
      (next) => {
        if (!busy && !isDownloading) open = next;
      }
    "
    ><DialogContent
      :show-close-button="!busy && !isDownloading"
      @close-auto-focus="!open && (report = undefined)"
      class="max-h-[90dvh] overflow-y-auto sm:max-w-4xl"
    >
      <DialogHeader
        ><DialogTitle>{{ t('imports.title') }}</DialogTitle
        ><DialogDescription>{{ t('imports.hint') }}</DialogDescription></DialogHeader
      >
      <div class="flex flex-wrap gap-2">
        <Select
          :model-value="extension"
          @update:model-value="extension = $event === 'csv' ? 'csv' : 'xlsx'"
          ><SelectTrigger :aria-label="t('imports.formatLabel')" class="w-28"
            ><SelectValue /></SelectTrigger
          ><SelectContent
            ><SelectItem value="xlsx">Excel</SelectItem
            ><SelectItem value="csv">CSV</SelectItem></SelectContent
          ></Select
        ><Button variant="outline" :disabled="isDownloading || busy" @click="download(false)">{{
          t('imports.template')
        }}</Button>
      </div>
      <FileUploadTrigger
        :label="t('imports.select')"
        :hint="filename"
        accept=".csv,.xlsx"
        :multiple="false"
        :disabled="busy || isDownloading"
        @files-selected="selectFile"
      />
      <p v-if="message" role="alert" class="text-sm text-destructive">{{ message }}</p>
      <template v-if="preview.length"
        ><div class="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{{
            t('imports.summary', {
              total: preview.length,
              valid: preview.length - invalid.length,
              invalid: invalid.length,
            })
          }}</Badge>
          <Select
            :model-value="filter"
            @update:model-value="filter = $event === 'errors' ? 'errors' : 'all'"
            ><SelectTrigger class="w-32" :aria-label="t('imports.filter')"
              ><SelectValue /></SelectTrigger
            ><SelectContent
              ><SelectItem value="all">{{ t('imports.all') }}</SelectItem
              ><SelectItem value="errors">{{ t('imports.errors') }}</SelectItem></SelectContent
            ></Select
          >
          <Button
            v-if="invalid.length"
            variant="outline"
            size="sm"
            :disabled="isDownloading || busy"
            @click="download(true)"
            >{{ t('imports.errorReport') }}</Button
          >
        </div>
        <div class="max-h-64 overflow-auto">
          <Table
            ><TableHeader
              ><TableRow
                ><TableHead>#</TableHead
                ><TableHead v-for="c in columns" :key="c.key">{{ title(c) }}</TableHead
                ><TableHead>{{ t('imports.error') }}</TableHead></TableRow
              ></TableHeader
            >
            <TableBody
              ><TableRow v-for="row in shown" :key="row.rowNumber"
                ><TableCell>{{ row.rowNumber }}</TableCell
                ><TableCell
                  v-for="c in columns"
                  :key="c.key"
                  :class="{
                    'bg-destructive/10 text-destructive':
                      row.issues[c.key] || errors.get(row.rowNumber)?.field === c.key,
                  }"
                  >{{ row.cells[c.key] }}</TableCell
                ><TableCell class="text-destructive">{{ rowError(row) }}</TableCell></TableRow
              ></TableBody
            ></Table
          >
        </div></template
      >
      <div v-if="report" role="status" class="space-y-2">
        <p>{{ t('imports.result', { created: report.created, failed: report.failed }) }}</p>
        <template v-if="report.credentials?.length"
          ><p class="text-sm">{{ t('imports.credentials') }}</p>
          <ul class="max-h-40 overflow-auto font-mono text-sm">
            <li v-for="issued in report.credentials" :key="issued.username">
              {{ issued.username }} · {{ issued.temporaryPassword }}
            </li>
          </ul></template
        >
      </div>
      <DialogFooter
        ><Button variant="outline" :disabled="busy || isDownloading" @click="open = false">{{
          t('imports.close')
        }}</Button
        ><Button :disabled="busy || isDownloading || !valid.length || !!report" @click="submit">
          <LoaderCircle
            v-if="busy"
            class="size-4 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
          {{ busy ? t('table.batch.pending') : t('imports.submit') }}</Button
        ></DialogFooter
      >
    </DialogContent></Dialog
  >
</template>
