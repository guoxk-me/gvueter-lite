<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { shallowRef, h } from 'vue';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import { DataTable, type DataTableColumn, type TableRequest } from '@/components/table';

import ExampleFilterSelect from './ExampleFilterSelect.vue';
import type { FormField } from '@/components/form';
import { useQueryRuntime } from '@/query/runtime';
import ExampleTableLayout from './ExampleTableLayout.vue';
import {
  departmentQuery,
  type Department,
  type ListPreview,
  type ListPreviewState,
  type BusinessSearch,
  businessSearchDefaults,
} from './structure-query';
const runtime = useQueryRuntime();
const state = shallowRef<ListPreviewState>('normal');
const columns: readonly DataTableColumn<Department>[] = [
  { id: 'name', title: '部门名称', field: 'name', sortField: 'name', width: 340 },
  { id: 'code', title: '部门编号', field: 'id', width: 150 },
  {
    id: 'childrenCount',
    title: '直属部门',
    read: (row) => row.childCount ?? row.children?.length ?? 0,
    width: 110,
    align: 'right',
  },
  { id: 'manager', title: '负责人', field: 'manager', width: 140 },
  { id: 'members', title: '人数', field: 'members', width: 100, align: 'right' },
  { id: 'status', title: '状态', read: (row) => (row.isActive ? '正常' : '已归档'), width: 120 },
];
const fields = [
  {
    name: 'keyword',
    label: '部门关键词',
    control: 'input',
    props: { placeholder: '部门、负责人或编号' },
  },
  {
    name: 'owner',
    label: '负责人',
    control: 'input',
    render: (context) =>
      h(ExampleFilterSelect, {
        context,
        choices: ['林安', '陈晨', '周宁', '许言', '陆青', '顾言', '沈星', '未分配', '叶林'],
      }),
  },
  {
    name: 'status',
    label: '部门状态',
    control: 'input',
    render: (context) => h(ExampleFilterSelect, { context, choices: ['正常', '已归档'] }),
  },
] as const satisfies readonly FormField<BusinessSearch>[];
const query = (request: TableRequest<BusinessSearch, ListPreview>) =>
  departmentQuery(runtime.identity.value?.context ?? '', request);
</script>
<template>
  <ExampleTableLayout
    v-model="state"
    description="组织架构 · 搜索保留祖先路径，名称排序只调整同级节点"
  >
    <template #instructions
      ><p class="leading-5">
        父子独立选择，收起保留选择；全选包含隐藏子节点，归档节点不可选。
      </p></template
    >
    <template #default="{ preview, restoreNormal }">
      <DataTable
        table-id="部门树形表格"
        :query="query"
        :columns="columns"
        :search-fields="fields"
        search-summary
        :search-defaults="businessSearchDefaults"
        :query-context="preview"
        :get-children="(row) => row.children"
        :get-row-label="(row) => row.name"
        :paginated="false"
        selectable
        :is-row-selectable="(row) => row.isActive"
      >
        <template
          #toolbar="{
            expandAll,
            collapseAll,
            clearSelection,
            selectedIds,
            canExpandAll,
            canCollapseAll,
          }"
        >
          <h2 class="mr-auto text-sm font-semibold">部门与团队</h2>
          <div class="example-tree-actions flex flex-wrap gap-2">
            <Button variant="outline" :disabled="!canExpandAll" @click="expandAll">展开全部</Button>
            <Button variant="outline" :disabled="!canCollapseAll" @click="collapseAll"
              >收起全部</Button
            >
            <Button variant="ghost" :disabled="!selectedIds.length" @click="clearSelection()"
              >取消选择</Button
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
            >匹配</span
          >
        </template>
        <template #cell-status="{ row }">
          <Badge
            variant="outline"
            :class="
              row.isActive
                ? 'border-emerald-600/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'text-muted-foreground'
            "
            >{{ row.isActive ? '正常' : '已归档' }}</Badge
          >
        </template>
        <!-- AI modified: matching nodes and retained ancestor paths describe different counts. -->
        <template #result-summary="{ records, search, selectedIds }">
          <template v-if="search.keyword.trim() || search.owner || search.status"
            >匹配 {{ records.filter((department) => department.isSearchMatch).length }} 个 · 展示
            {{ records.length }} 个节点</template
          >
          <template v-else>共 {{ records.length }} 个节点</template>
          · 已选 {{ selectedIds.length }} 个
        </template>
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
