<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { FormDrawer, type EditorContext, type FormField } from '@/components/form';
import {
  DataTable,
  TableRowActions,
  type DataTableColumn,
  type DataTableHandle,
  type TableRequest,
} from '@/components/table';
import { PageContainer } from '@/components/layout';
import { useQueryRuntime } from '@/query/runtime';
import { useAppI18n } from '@/locales';
import { __QUERY_KEYS__, listRecords, createRecord, getRecord, updateRecord, deleteRecord } from '@/api/__NAME__';
import { inputSchema, type RecordInput, type ModuleRecord } from '@/api/__NAME__/contracts';

type EditorValues = {
  [K in keyof RecordInput]: RecordInput[K] extends number ? number | null : RecordInput[K];
};
import { labels } from './labels';
__SESSION_IMPORT__

const { t,locale } = useAppI18n();
const copy=computed(()=>locale.value==='en-US'?labels['en-US']:labels['zh-CN']);
__SESSION__
__FILTERS__
const runtime = useQueryRuntime();
const title = computed(() => t('nav.pages.__NAME__'));
const editOpen = ref(false);
const context = ref<EditorContext>({ mode: 'create' });
const table = useTemplateRef<DataTableHandle<ModuleRecord>>('table');
const fields = computed(
  () => [
__FIELDS__
  ] as const satisfies readonly FormField<EditorValues>[],
);
const columns = computed<readonly DataTableColumn<ModuleRecord>[]>(() => [
__COLUMNS__
  { id: 'actions', title: t('common.actions'), exportable: false },
]);
const query = (request: TableRequest<__SEARCH_TYPE__, undefined>) => ({
  queryKey: [...__QUERY_KEYS__.list(runtime.identity.value?.context ?? ''), request.page, request.pageSize__SEARCH_ARGUMENT__],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    listRecords(request.page, request.pageSize, signal__SEARCH_ARGUMENT__),
});
function openEditor(id?: string) {
  context.value = id ? { mode: 'edit', id } : { mode: 'create' };
  editOpen.value = true;
}
async function load(editor: EditorContext): Promise<EditorValues> {
  if (editor.mode === 'edit') return getRecord(String(editor.id));
  return { __DEFAULTS__ };
}
async function save(draft: EditorValues, editor: EditorContext) {
  const values = inputSchema.parse(draft);
  const saved =
    editor.mode === 'edit'
      ? await updateRecord(String(editor.id), values)
      : await createRecord(values);
  await table.value?.refresh();
  return saved;
}
async function remove(id: string) {
  await deleteRecord(id);
  await table.value?.refresh();
}
</script>
<template>
  <PageContainer layout="table" class="gap-3">
    <DataTable ref="table" table-id="__NAME__" :label="title" :columns="columns" :query="query" __SEARCH_BINDINGS__>
      <template #toolbar
        ><Button __CREATE_IF__ @click="openEditor()">{{ t('common.moduleActions.create') }}</Button></template
      >
      <template #cell-actions="{ row }"
        ><TableRowActions
          :row-label="title"
          :actions="[
            { id: 'edit', __EDIT_VISIBLE__ label: t('common.moduleActions.edit'), onClick: () => openEditor(row.id) },
            {
              id: 'delete', __DELETE_VISIBLE__
              label: t('common.moduleActions.remove'),
              variant: 'destructive',
              confirm: { title: t('common.moduleActions.confirm') },
              onClick: () => remove(row.id),
            },
          ]"
      /></template>
    </DataTable>
    <FormDrawer
      v-model:open="editOpen"
      :title="title"
      :context="context"
      :fields="fields"
      :load="load"
      :submit="save"
    />
  </PageContainer>
</template>
