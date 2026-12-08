<script setup lang="ts">
import { projectColumns, projectImportSchema } from './project-import';
import Can from '@/features/auth/Can.vue';
import { useSession } from '@/auth/session';
import { computed } from 'vue';
import { PageContainer } from '@/components/layout';
import {
  TableImportDialog,
  TableRowActions,
  DataTable,
  type DataTableColumn,
  type TableBatchAction,
  type TableRequest,
} from '@/components/table';
import type { FormField } from '@/components/form';
import { useQueryRuntime } from '@/query/runtime';
import { useAppI18n } from '@/locales';
import {
  removeProject,
  importProjects,
  projectQuery,
  setProjectActivity,
  type ProjectRecord,
  type ProjectSearch,
} from './project-query';

const { t } = useAppI18n();
const session = useSession();
const runtime = useQueryRuntime();
const fields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.tables.basic.keywordLabel'),
        control: 'input',
        props: { placeholder: t('pages.tables.basic.keywordPlaceholder') },
      },
      { name: 'activeOnly', label: t('pages.tables.basic.activeOnlyLabel'), control: 'switch' },
    ] as const satisfies readonly FormField<ProjectSearch>[],
);
const defaults: ProjectSearch = { keyword: '', activeOnly: false };
const columns = computed<readonly DataTableColumn<ProjectRecord>[]>(() => [
  {
    id: 'name',
    title: t('pages.tables.basic.columns.name'),
    field: 'name',
    sortField: 'name',
    width: 240,
    exportValue: (row) => `${row.name}（${row.id}）`,
  },
  { id: 'owner', title: t('pages.tables.basic.columns.owner'), field: 'owner', width: 125 },
  {
    id: 'department',
    title: t('pages.tables.basic.columns.department'),
    field: 'department',
    width: 140,
  },
  {
    id: 'status',
    title: t('pages.tables.basic.columns.status'),
    field: 'isActive',
    width: 115,
    exportValue: (row) =>
      row.isActive ? t('pages.tables.basic.statusActive') : t('pages.tables.basic.statusArchived'),
  },
  {
    id: 'updatedAt',
    title: t('pages.tables.basic.columns.updatedAt'),
    field: 'updatedAt',
    sortField: 'updatedAt',
    width: 150,
  },
]);
async function deleteProject(id: string) {
  const identity = runtime.identity.value;
  if (!identity || !session.can({ action: 'delete', subject: 'Components' })) return;
  removeProject(identity.accountId, id);
  await runtime.client.invalidateQueries({ queryKey: [identity.context, 'project-table'] });
}
const query = (request: TableRequest<ProjectSearch, undefined>) =>
  projectQuery(runtime.identity.value?.context ?? '', request, runtime.identity.value?.accountId);
const batchActions = computed<readonly TableBatchAction<ProjectRecord>[]>(() =>
  [false, true].map((isActive) => ({
    id: isActive ? 'activate' : 'archive',
    label: isActive ? t('pages.tables.basic.actionRestore') : t('pages.tables.basic.actionArchive'),
    eligible: (project) => project.isActive !== isActive,
    async execute(ids) {
      const identity = runtime.identity.value;
      if (!identity) throw new Error(t('pages.tables.basic.accountUnavailable'));
      setProjectActivity(identity.accountId, ids, isActive);
      await runtime.client.invalidateQueries({ queryKey: [identity.context, 'project-table'] });
    },
  })),
);
</script>

<template>
  <PageContainer layout="table" as="div" class="basic-table-page mx-auto max-w-[1440px] gap-4">
    <DataTable
      fill-height
      class="project-table min-w-0 rounded-xl bg-card text-[13px]"
      table-id="basic-table"
      :legacy-table-ids="['项目列表', 'Projects']"
      :label="t('pages.tables.basic.tableId')"
      :query="query"
      :columns="columns"
      :search-fields="fields"
      search-summary
      :search-defaults="defaults"
      :batch-actions="session.can({ action: 'update', subject: 'Components' }) ? batchActions : []"
      selectable
      row-draggable
      show-index
      :page-size="10"
      :page-size-options="[10, 20, 50]"
    >
      <template #toolbar>
        <div class="min-w-0 flex-1 max-md:basis-full">
          <div class="flex min-h-11 items-center gap-2 md:min-h-8 md:gap-3">
            <Can :permission="{ action: 'create', subject: 'Components' }"
              ><TableImportDialog
                :columns="projectColumns"
                :schema="projectImportSchema"
                unique-key="id"
                :on-import="
                  async (rows) => {
                    const identity = runtime.identity.value;
                    if (!identity) throw new Error(t('pages.tables.basic.accountUnavailable'));
                    return importProjects(identity.accountId, rows);
                  }
                "
                @imported="
                  runtime.client.invalidateQueries({
                    queryKey: [runtime.identity.value?.context ?? '', 'project-table'],
                  })
                "
            /></Can>
            <h2 class="shrink-0 text-sm font-semibold">{{ t('pages.tables.basic.heading') }}</h2>
          </div>
        </div>
      </template>
      <template #cell-name="{ row }">
        <div class="flex items-center justify-between gap-1">
          <div class="min-w-0 break-words">
            <p class="font-medium text-foreground">{{ row.name }}</p>
            <p class="mt-0.5 font-mono text-xs text-muted-foreground">{{ row.id }}</p>
          </div>
          <Can
            :permission="{ action: 'delete', subject: 'Components' }"
            mode="disable"
            v-slot="{ disabled }"
          >
            <TableRowActions
              :row-label="row.name"
              :actions="[
                {
                  id: 'delete',
                  label: t('common.delete'),
                  disabled,
                  variant: 'destructive',
                  confirm: { title: t('common.moduleActions.confirm') },
                  onClick: () => deleteProject(row.id),
                },
              ]"
            />
          </Can>
        </div>
      </template>

      <template #cell-status="{ row }">
        <span
          class="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium"
          :class="
            row.isActive
              ? 'bg-[#eef7f2] text-[#2b6e4e] dark:bg-emerald-500/15 dark:text-emerald-400'
              : 'bg-secondary text-muted-foreground'
          "
          ><span
            class="size-1.5 rounded-full"
            :class="row.isActive ? 'bg-[#3c9a6c] dark:bg-emerald-400' : 'bg-current opacity-60'"
            aria-hidden="true"
          />{{
            row.isActive
              ? t('pages.tables.basic.statusActive')
              : t('pages.tables.basic.statusArchived')
          }}</span
        >
      </template>
    </DataTable>
  </PageContainer>
</template>

<style scoped>
/* AI modified: keep the example's density local while using a clean borderless surface. */
.project-table {
  --table-row-height: 57px;
}
.project-table :deep(table) {
  min-width: 720px;
}
.project-table :deep(th:first-child),
.project-table :deep(td:first-child) {
  width: 48px;
}
.project-table :deep(th button:not([role='checkbox'])) {
  padding-inline: 0;
}
.project-table :deep(button),
.project-table :deep(input:not([type='hidden'])) {
  min-height: 44px;
}
.project-table :deep(button[role='checkbox']) {
  min-height: 16px;
}
.project-table :deep(button[role='switch']) {
  min-height: 0;
}
.project-table :deep(button[data-slot='field-clear']) {
  min-height: 24px;
}
@media (max-width: 767px) {
  /* AI modified: enlarge touch targets without stretching checkbox or switch visuals. */
  .project-table :deep(button[role='checkbox']::after),
  .project-table :deep(button[role='switch']::after) {
    top: calc(50% - 22px);
    bottom: calc(50% - 22px);
  }
}
@media (min-width: 768px) {
  .project-table :deep(button),
  .project-table :deep(input:not([type='hidden'])) {
    min-height: 32px;
  }
  .project-table :deep([data-slot='table-toolbar-right'] button) {
    min-height: 28px;
  }
  .project-table :deep(button[role='checkbox']) {
    min-height: 16px;
  }
  .project-table :deep(button[role='switch']) {
    min-height: 0;
  }
  .project-table :deep(button[data-slot='field-clear']) {
    min-height: 24px;
  }
}
</style>
