<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { shallowRef } from 'vue';

import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from '@/components/ui/select';

import { ChevronRight } from '@lucide/vue';
import { DataTable, type DataTableColumn, type TableRequest } from '@/components/table';
import type { FormField } from '@/components/form';
import { useQueryRuntime } from '@/query/runtime';
import {
  projectQuery,
  type ExampleProject,
  type ProjectSearch,
  type PreviewState,
} from './project-query';

const runtime = useQueryRuntime();
const previewState = shallowRef<PreviewState>('normal');
const fields = [
  {
    name: 'keyword',
    label: '项目关键词',
    control: 'input',
    props: { placeholder: '搜索项目名称、编号或负责人' },
  },
  { name: 'activeOnly', label: '仅显示进行中的项目', control: 'switch' },
] as const satisfies readonly FormField<ProjectSearch>[];
const defaults: ProjectSearch = { keyword: '', activeOnly: false };
const columns: readonly DataTableColumn<ExampleProject>[] = [
  { id: 'name', title: '项目名称', field: 'name', sortField: 'name' },
  { id: 'owner', title: '负责人', field: 'owner' },
  { id: 'department', title: '所属团队', field: 'department' },
  { id: 'status', title: '状态', field: 'isActive' },
  { id: 'updatedAt', title: '最近更新', field: 'updatedAt', sortField: 'updatedAt' },
];
const query = (request: TableRequest<ProjectSearch, PreviewState>) =>
  projectQuery(runtime.identity.value?.context ?? '', request);
// AI modified: explicit demo states make loading and failure feedback reviewable without changing real data.
function selectPreview(state: unknown) {
  if (state === 'normal' || state === 'empty' || state === 'error' || state === 'slow')
    previewState.value = state;
}
</script>

<template>
  <div class="table-example mx-auto flex w-full min-w-0 max-w-[1440px] flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-[13px] leading-6 text-muted-foreground">
        项目列表 · 示例数据，用于体验筛选、排序与分页。
      </p>
      <!-- AI modified: shared disclosure provides consistent keyboard and expanded-state behavior. -->
      <Collapsible class="text-xs text-muted-foreground">
        <CollapsibleTrigger as-child
          ><Button
            variant="ghost"
            type="button"
            data-slot="example-preview-trigger"
            class="group min-h-11 h-auto justify-start px-0 py-2 whitespace-normal text-left md:min-h-8"
            ><ChevronRight
              data-icon="inline-start"
              class="shrink-0 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
              aria-hidden="true"
            />
            查看状态示例
          </Button></CollapsibleTrigger
        ><CollapsibleContent>
          <div class="mt-2 flex items-center gap-3">
            <Label for="table-preview-state">展示状态</Label>
            <!-- AI modified: use the same styled popup for filters, demo states and pagination. -->
            <Select :model-value="previewState" @update:model-value="selectPreview"
              ><SelectTrigger id="table-preview-state" class="min-h-11 md:min-h-8"
                ><SelectValue /></SelectTrigger
              ><SelectContent position="popper" :collision-padding="8"
                ><SelectGroup>
                  <SelectItem value="normal">正常数据</SelectItem>
                  <SelectItem value="empty">空数据</SelectItem>
                  <SelectItem value="slow">慢速加载</SelectItem>
                  <SelectItem value="error">加载失败</SelectItem>
                </SelectGroup></SelectContent
              ></Select
            >
          </div>
        </CollapsibleContent></Collapsible
      >
    </div>
    <DataTable
      class="project-table min-w-0 rounded-xl border border-border bg-card p-4 text-[13px] md:p-5"
      table-id="项目列表示例"
      :query="query"
      :columns="columns"
      :search-fields="fields"
      search-summary
      :search-defaults="defaults"
      :query-context="previewState"
      selectable
      :page-size="10"
      :page-size-options="[10, 20, 50]"
    >
      <template #toolbar="{ selectedIds, clearSelection, error }">
        <div class="min-w-0 flex-1">
          <!-- AI modified: reserve a compact count line and cancel target so selecting rows never reflows the mobile toolbar. -->
          <div class="flex min-h-11 items-center gap-2 md:min-h-8 md:gap-3">
            <div class="min-w-0 flex-1 md:flex md:items-center md:gap-3">
              <h2 class="text-sm font-semibold">项目列表</h2>
              <p role="status" class="min-h-5 text-xs leading-5 text-muted-foreground">
                <span v-if="selectedIds.length"
                  >已选择 {{ selectedIds.length }} 项<span class="sr-only md:not-sr-only"
                    >（当前页）</span
                  ></span
                >
                <span v-else class="md:invisible">仅选择当前页</span>
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              class="shrink-0"
              :class="!selectedIds.length && 'invisible'"
              :aria-hidden="!selectedIds.length"
              :disabled="!selectedIds.length"
              :tabindex="selectedIds.length ? 0 : -1"
              @click="clearSelection()"
              >取消选择</Button
            >
          </div>
          <p v-if="error" role="alert" class="mt-2 text-xs text-destructive">
            加载未成功，请切回正常数据后重试。
          </p>
          <p class="mt-2 text-xs leading-5 text-muted-foreground md:hidden">
            左右滑动表格可查看完整列。
          </p>
        </div>
      </template>
      <template #cell-name="{ row }">
        <div class="min-w-48">
          <p class="font-medium text-foreground">{{ row.name }}</p>
          <p class="mt-1 text-xs text-muted-foreground">{{ row.id }}</p>
        </div>
      </template>
      <template #cell-status="{ row }">
        <span
          class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs"
          :class="
            row.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-muted text-muted-foreground'
          "
          ><span class="size-1.5 rounded-full bg-current" aria-hidden="true" />{{
            row.isActive ? '进行中' : '已归档'
          }}</span
        >
      </template>
    </DataTable>
  </div>
</template>

<style scoped>
/* AI modified: keep the example's density local while reusing shared query and form behavior. */
.project-table :deep(form) {
  padding-bottom: 20px;
  border-bottom: 1px solid var(--border);
}
.project-table {
  --table-row-height: 57px;
}
/* AI modified: extend the sticky footer through the shell gutter so rows cannot peek below it. */
.project-table :deep([data-slot='table-pagination']) {
  bottom: calc(-1 * var(--shell-content-gutter, 0px));
}
.project-table :deep([data-slot='table-viewport']) {
  border: 1px solid var(--border);
  border-radius: 8px;
}
.project-table :deep(table) {
  min-width: 720px;
}
.project-table :deep(thead) {
  background: var(--muted);
}
.project-table :deep(th),
.project-table :deep(td) {
  padding: 8px 16px;
}
.project-table :deep(th:first-child),
.project-table :deep(td:first-child) {
  width: 48px;
}
.project-table :deep(th button:not([role='checkbox'])) {
  padding-inline: 0;
}
.project-table :deep(button),
.project-table :deep(select),
.project-table :deep(input:not([type='hidden'])) {
  min-height: 44px;
}
.project-table :deep(button[role='checkbox']) {
  min-height: 16px;
}
.project-table :deep(button[role='switch']) {
  min-height: 0;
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
  .project-table :deep(select),
  .project-table :deep(input:not([type='hidden'])) {
    min-height: 32px;
  }
  .project-table :deep(button[role='checkbox']) {
    min-height: 16px;
  }
  .project-table :deep(button[role='switch']) {
    min-height: 0;
  }
}
</style>
