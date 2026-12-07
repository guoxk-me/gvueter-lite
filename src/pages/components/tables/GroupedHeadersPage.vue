<script setup lang="ts">
import { PageContainer } from '@/components/layout';
import './structure-example.css';
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed } from 'vue';
import { DataTable, type DataTableColumn, type TableRequest } from '@/components/table';

import type { FormField } from '@/components/form';
import { useQueryRuntime } from '@/query/runtime';
import { useAppI18n } from '@/locales';
import {
  performances,
  tableListQuery,
  type TeamPerformance,
  type BusinessSearch,
  businessSearchDefaults,
} from './structure-query';
const { t } = useAppI18n();
const runtime = useQueryRuntime();
const fields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.tables.grouped.keywordLabel'),
        control: 'input',
        props: { placeholder: t('pages.tables.grouped.keywordPlaceholder') },
      },
      {
        name: 'owner',
        label: t('pages.tables.grouped.managerLabel'),
        control: 'select',
        props: { options: ['林安', '陈晨', '周宁', '许言'] },
      },
      {
        name: 'region',
        label: t('pages.tables.grouped.regionLabel'),
        control: 'select',
        props: {
          options: [
            { value: '华东', label: t('pages.tables.orders.region.east') },
            { value: '华南', label: t('pages.tables.orders.region.south') },
            { value: '华北', label: t('pages.tables.orders.region.north') },
            { value: '西南', label: t('pages.tables.orders.region.southwest') },
          ],
        },
      },
      {
        name: 'updatedOn',
        label: t('pages.tables.grouped.updatedAtLabel'),
        control: 'date',
      },
    ] as const satisfies readonly FormField<BusinessSearch>[],
);
// AI modified: mixed-depth headers exercise both horizontal groups and vertically spanning leaves.
const columns = computed<readonly DataTableColumn<TeamPerformance>[]>(() => [
  {
    id: 'name',
    title: t('pages.tables.grouped.columns.name'),
    field: 'name',
    width: 120,
    fixed: 'left',
    fixedOnMobile: true,
  },
  { id: 'manager', title: t('pages.tables.grouped.columns.manager'), field: 'manager', width: 88 },
  {
    id: 'halfYear',
    title: t('pages.tables.grouped.columns.firstHalf'),
    children: [
      {
        id: 'q1',
        title: t('pages.tables.grouped.columns.q1'),
        children: [
          {
            id: 'q1Target',
            title: t('pages.tables.grouped.columns.q1Target'),
            field: 'q1Target',
            sortField: 'q1Target',
            width: 108,
            align: 'right',
            summary: (rows) => rows.reduce((sum, row) => sum + row.q1Target, 0),
          },
          {
            id: 'q1Actual',
            title: t('pages.tables.grouped.columns.q1Actual'),
            field: 'q1Actual',
            sortField: 'q1Actual',
            width: 108,
            align: 'right',
            summary: (rows) => rows.reduce((sum, row) => sum + row.q1Actual, 0),
          },
        ],
      },
      {
        id: 'q2',
        title: t('pages.tables.grouped.columns.q2'),
        children: [
          {
            id: 'q2Target',
            title: t('pages.tables.grouped.columns.q2Target'),
            field: 'q2Target',
            sortField: 'q2Target',
            width: 108,
            align: 'right',
            summary: (rows) => rows.reduce((sum, row) => sum + row.q2Target, 0),
          },
          {
            id: 'q2Actual',
            title: t('pages.tables.grouped.columns.q2Actual'),
            field: 'q2Actual',
            sortField: 'q2Actual',
            width: 108,
            align: 'right',
            summary: (rows) => rows.reduce((sum, row) => sum + row.q2Actual, 0),
          },
        ],
      },
      {
        id: 'total',
        title: t('pages.tables.grouped.columns.totalActual'),
        read: (row) => row.q1Actual + row.q2Actual,
        width: 96,
        align: 'right',
        summary: (rows) => rows.reduce((sum, row) => sum + row.q1Actual + row.q2Actual, 0),
      },
    ],
  },
  {
    id: 'achievement',
    title: t('pages.tables.grouped.columns.rate'),
    tooltip: t('pages.tables.grouped.columns.rateTooltip'),
    read: (row) =>
      `${(((row.q1Actual + row.q2Actual) / (row.q1Target + row.q2Target)) * 100).toFixed(1)}%`,
    width: 172,
    align: 'right',
    summary: (rows) => {
      const target = rows.reduce((sum, row) => sum + row.q1Target + row.q2Target, 0);
      const actual = rows.reduce((sum, row) => sum + row.q1Actual + row.q2Actual, 0);
      return target > 0 ? `${((actual / target) * 100).toFixed(1)}%` : '—';
    },
  },
  {
    id: 'gap',
    title: t('pages.tables.grouped.columns.gap'),
    tooltip: t('pages.tables.grouped.columns.gapTooltip'),
    // AI modified: state the business meaning instead of making a negative gap look like a loss.
    read: (row) => {
      const gap = row.q1Target + row.q2Target - row.q1Actual - row.q2Actual;
      return gap > 0
        ? t('pages.tables.grouped.gapShort', { amount: gap })
        : gap < 0
          ? t('pages.tables.grouped.gapOver', { amount: Math.abs(gap) })
          : t('pages.tables.grouped.gapMet');
    },
    width: 204,
    align: 'right',
  },
  {
    id: 'updatedAt',
    title: t('pages.tables.grouped.columns.updatedAt'),
    field: 'updatedAt',
    width: 114,
  },
]);
const query = (request: TableRequest<BusinessSearch, undefined>) =>
  tableListQuery(runtime.identity.value?.context ?? '', 'grouped-table', performances, request);
</script>
<template>
  <PageContainer layout="table" class="structure-example">
    <DataTable
      fill-height
      table-id="grouped-table"
      :legacy-table-ids="['季度业绩表格', 'Quarterly performance']"
      :label="t('pages.tables.grouped.tableId')"
      :query="query"
      :columns="columns"
      :search-fields="fields"
      search-summary
      :search-defaults="businessSearchDefaults"
      :page-size="10"
      :page-size-options="[10, 20]"
    >
      <!-- AI modified: units remain outside horizontal scrolling so every metric retains its meaning. -->
      <template #toolbar
        ><div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 class="text-sm font-semibold">{{ t('pages.tables.grouped.heading') }}</h2>
          <span data-slot="table-unit" class="text-xs text-muted-foreground">{{
            t('pages.tables.grouped.unit')
          }}</span>
        </div></template
      >
      <template #cell-total="{ value }">
        <span class="font-medium tabular-nums text-foreground">{{ value }}</span>
      </template>
      <template #cell-achievement="{ value }">
        <span class="font-medium tabular-nums text-accent-foreground">{{ value }}</span>
      </template>
      <template #cell-gap="{ row, value }">
        <span
          class="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium tabular-nums"
          :class="
            row.q1Target + row.q2Target - row.q1Actual - row.q2Actual <= 0
              ? 'bg-[#eef7f2] text-[#2b6e4e] dark:bg-emerald-500/15 dark:text-emerald-400'
              : 'bg-[#fdf5ea] text-[#966222] dark:bg-amber-500/15 dark:text-amber-400'
          "
          >{{ value }}</span
        >
      </template>
      <template #cell-updatedAt="{ value }">
        <span class="tabular-nums text-muted-foreground">{{ value }}</span>
      </template>
    </DataTable>
  </PageContainer>
</template>
