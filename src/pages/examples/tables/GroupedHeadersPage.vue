<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { shallowRef, h } from 'vue';

import { Button } from '@/components/ui/button';

import { DataTable, type DataTableColumn, type TableRequest } from '@/components/table';

import ExampleFilterSelect from './ExampleFilterSelect.vue';
import ExampleFilterDate from './ExampleFilterDate.vue';
import type { FormField } from '@/components/form';
import { useQueryRuntime } from '@/query/runtime';
import ExampleTableLayout from './ExampleTableLayout.vue';
import {
  performances,
  exampleListQuery,
  type TeamPerformance,
  type ListPreview,
  type ListPreviewState,
  type BusinessSearch,
  businessSearchDefaults,
} from './structure-query';
const runtime = useQueryRuntime();
const state = shallowRef<ListPreviewState>('normal');
const fields = [
  {
    name: 'keyword',
    label: '团队关键词',
    control: 'input',
    props: { placeholder: '团队名称、负责人或编号' },
  },
  {
    name: 'owner',
    label: '负责人',
    control: 'input',
    render: (context) =>
      h(ExampleFilterSelect, { context, choices: ['林安', '陈晨', '周宁', '许言'] }),
  },
  {
    name: 'region',
    label: '业务区域',
    control: 'input',
    render: (context) =>
      h(ExampleFilterSelect, { context, choices: ['华东', '华南', '华北', '西南'] }),
  },

  // AI modified: date and multi-select examples participate in the existing query/reset lifecycle.
  {
    name: 'updatedOn',
    label: '更新日期',
    control: 'input',
    render: (context) => h(ExampleFilterDate, { context, label: '更新日期' }),
  },
] as const satisfies readonly FormField<BusinessSearch>[];
// AI modified: mixed-depth headers exercise both horizontal groups and vertically spanning leaves.
const columns: readonly DataTableColumn<TeamPerformance>[] = [
  { id: 'name', title: '团队名称', field: 'name', width: 120, fixed: 'left', fixedOnMobile: true },
  { id: 'manager', title: '负责人', field: 'manager', width: 100 },
  {
    id: 'halfYear',
    title: '上半年业绩（万元）',
    children: [
      {
        id: 'q1',
        title: '第一季度',
        children: [
          {
            id: 'q1Target',
            title: '一季度目标',
            field: 'q1Target',
            sortField: 'q1Target',
            width: 130,
            align: 'right',
          },
          {
            id: 'q1Actual',
            title: '一季度完成',
            field: 'q1Actual',
            sortField: 'q1Actual',
            width: 130,
            align: 'right',
          },
        ],
      },
      {
        id: 'q2',
        title: '第二季度',
        children: [
          {
            id: 'q2Target',
            title: '二季度目标',
            field: 'q2Target',
            sortField: 'q2Target',
            width: 130,
            align: 'right',
          },
          {
            id: 'q2Actual',
            title: '二季度完成',
            field: 'q2Actual',
            sortField: 'q2Actual',
            width: 130,
            align: 'right',
          },
        ],
      },
      {
        id: 'total',
        title: '累计完成',
        read: (row) => row.q1Actual + row.q2Actual,
        width: 120,
        align: 'right',
      },
    ],
  },
  {
    id: 'achievement',
    title: '上半年达成率',
    read: (row) =>
      `${(((row.q1Actual + row.q2Actual) / (row.q1Target + row.q2Target)) * 100).toFixed(1)}%`,
    width: 140,
    align: 'right',
  },
  {
    id: 'gap',
    title: '距目标差额（万元）',
    // AI modified: state the business meaning instead of making a negative gap look like a loss.
    read: (row) => {
      const gap = row.q1Target + row.q2Target - row.q1Actual - row.q2Actual;
      return gap > 0 ? `还差 ${gap}` : gap < 0 ? `超额 ${Math.abs(gap)}` : '已达标';
    },
    width: 170,
    align: 'right',
  },
  { id: 'updatedAt', title: '更新日期', field: 'updatedAt', width: 140 },
];
const query = (request: TableRequest<BusinessSearch, ListPreview>) =>
  exampleListQuery(runtime.identity.value?.context ?? '', 'grouped-example', performances, request);
</script>
<template>
  <ExampleTableLayout v-model="state" description="季度业绩 · 三级分组表头、跨行标题与数值排序">
    <template #instructions
      ><p class="leading-5">
        点击具体指标排序；左右滑动查看完整季度数据，团队名称始终保留。
      </p></template
    >
    <template #default="{ preview, restoreNormal }">
      <DataTable
        table-id="季度业绩表格"
        :query="query"
        :columns="columns"
        :search-fields="fields"
        search-summary
        :search-defaults="businessSearchDefaults"
        :query-context="preview"
        :page-size="10"
        :page-size-options="[10, 20]"
      >
        <!-- AI modified: units remain outside horizontal scrolling so every metric retains its meaning. -->
        <template #toolbar
          ><div class="mr-auto flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 class="text-sm font-semibold">部门季度业绩</h2>
            <span data-slot="table-unit" class="text-xs text-muted-foreground">单位：万元</span>
          </div></template
        >
        <template #error-actions="{ focusResults, isFetching }">
          <template v-if="preview.state === 'error'">
            <p>持续失败演示，重试仍会失败。</p>
            <Button
              variant="outline"
              :disabled="isFetching"
              @click="
                restoreNormal();
                focusResults();
              "
              >恢复正常列表</Button
            >
          </template>
        </template>
      </DataTable>
    </template>
  </ExampleTableLayout>
</template>
