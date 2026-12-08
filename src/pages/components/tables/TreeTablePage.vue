<script setup lang="ts">
import { PageContainer } from '@/components/layout';
import './structure-example.css';
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed } from 'vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import { DataTable, type DataTableColumn, type TableRequest } from '@/components/table';

import type { FormField } from '@/components/form';
import { useQueryRuntime } from '@/query/runtime';
import { useAppI18n } from '@/locales';
import {
  departmentQuery,
  type Department,
  type BusinessSearch,
  businessSearchDefaults,
} from './structure-query';
const { t } = useAppI18n();
const runtime = useQueryRuntime();
const columns = computed<readonly DataTableColumn<Department>[]>(() => [
  {
    id: 'name',
    title: t('pages.tables.tree.columns.name'),
    field: 'name',
    sortField: 'name',
    width: 340,
  },
  { id: 'code', title: t('pages.tables.tree.columns.code'), field: 'id', width: 150 },
  {
    id: 'childrenCount',
    title: t('pages.tables.tree.columns.childrenCount'),
    read: (row) => row.childCount ?? row.children?.length ?? 0,
    width: 110,
    align: 'right',
  },
  { id: 'manager', title: t('pages.tables.tree.columns.manager'), field: 'manager', width: 140 },
  {
    id: 'members',
    title: t('pages.tables.tree.columns.members'),
    field: 'members',
    width: 100,
    align: 'right',
  },
  {
    id: 'status',
    title: t('pages.tables.tree.columns.status'),
    read: (row) =>
      row.isActive ? t('pages.tables.tree.statusNormal') : t('pages.tables.tree.statusArchived'),
    width: 120,
  },
]);
const fields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.tables.tree.keywordLabel'),
        control: 'input',
        props: { placeholder: t('pages.tables.tree.keywordPlaceholder') },
      },
      {
        name: 'owner',
        label: t('pages.tables.tree.managerLabel'),
        control: 'select',
        props: {
          options: ['林安', '陈晨', '周宁', '许言', '陆青', '顾言', '沈星', '未分配', '叶林'],
          searchable: true,
        },
      },
      {
        name: 'status',
        label: t('pages.tables.tree.statusLabel'),
        control: 'select',
        props: {
          options: [
            { value: '正常', label: t('pages.tables.tree.statusNormal') },
            { value: '已归档', label: t('pages.tables.tree.statusArchived') },
          ],
        },
      },
    ] as const satisfies readonly FormField<BusinessSearch>[],
);
const query = (request: TableRequest<BusinessSearch, undefined>) =>
  departmentQuery(runtime.identity.value?.context ?? '', request);
</script>
<template>
  <PageContainer layout="table" class="structure-example">
    <DataTable
      virtual-scroll
      fill-height
      table-id="tree-table"
      :legacy-table-ids="['部门树形表格', 'Departments tree']"
      :label="t('pages.tables.tree.tableId')"
      :query="query"
      :columns="columns"
      :search-fields="fields"
      search-summary
      :search-defaults="businessSearchDefaults"
      :get-children="(row) => row.children"
      :get-row-label="(row) => row.name"
      :paginated="false"
      selectable
      :is-row-selectable="(row) => row.isActive"
    >
      <template #toolbar="{ expandAll, collapseAll, canExpandAll, canCollapseAll }">
        <h2 class="shrink-0 text-sm font-semibold">{{ t('pages.tables.tree.heading') }}</h2>
        <div
          data-slot="tree-toolbar-actions"
          class="max-md:order-1 max-md:basis-full inline-flex items-center rounded-lg bg-secondary/80 p-0.5"
        >
          <Button
            variant="ghost"
            class="h-11 rounded-md px-2.5 text-xs font-medium text-foreground/80 hover:bg-card hover:text-foreground hover:shadow-2xs md:h-7"
            :disabled="!canExpandAll"
            @click="expandAll"
            >{{ t('pages.tables.tree.expandAll') }}</Button
          >
          <span aria-hidden="true" class="mx-0.5 h-3.5 w-px bg-border/80" />
          <Button
            variant="ghost"
            class="h-11 rounded-md px-2.5 text-xs font-medium text-foreground/80 hover:bg-card hover:text-foreground hover:shadow-2xs md:h-7"
            :disabled="!canCollapseAll"
            @click="collapseAll"
            >{{ t('pages.tables.tree.collapseAll') }}</Button
          >
        </div>
      </template>
      <!-- AI modified: identify actual search hits separately from retained ancestor paths and descendants. -->
      <template #cell-name="{ row }">
        <span :class="row.isSearchMatch && 'font-medium text-primary'">{{ row.name }}</span>
        <span
          v-if="row.isSearchMatch"
          data-slot="tree-search-match"
          class="shrink-0 rounded bg-primary/10 px-1.5 py-1 text-xs text-primary"
          >{{ t('pages.tables.tree.matchBadge') }}</span
        >
      </template>
      <template #cell-status="{ row }">
        <Badge
          variant="secondary"
          class="rounded-md border-0 px-2 py-0.5 font-medium"
          :class="
            row.isActive
              ? 'bg-[#eef7f2] text-[#2b6e4e] dark:bg-emerald-500/15 dark:text-emerald-400'
              : 'bg-secondary text-muted-foreground'
          "
          >{{
            row.isActive
              ? t('pages.tables.tree.statusNormal')
              : t('pages.tables.tree.statusArchived')
          }}</Badge
        >
      </template>
      <!-- AI modified: matching nodes and retained ancestor paths describe different counts. -->
      <template #result-summary="{ records, search, selectedIds }">
        <template v-if="search.keyword.trim() || search.owner || search.status">{{
          t('pages.tables.tree.summaryMatch', {
            matched: records.filter((department) => department.isSearchMatch).length,
            total: records.length,
          })
        }}</template>
        <template v-else>{{
          t('pages.tables.tree.summaryTotal', { total: records.length })
        }}</template
        >{{ t('pages.tables.tree.summarySelected', { count: selectedIds.length }) }}
      </template>
    </DataTable>
  </PageContainer>
</template>
