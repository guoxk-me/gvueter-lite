<script
  setup
  lang="ts"
  generic="T extends object, S extends object = Record<string, never>, C = undefined"
>
// AI modified: explicit imports expose dependencies to type and boundary checks.
import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  shallowRef,
  useSlots,
  useTemplateRef,
  watch,
  type VNodeChild,
} from 'vue';

import { SchemaForm, type FormField, type FormHandle, type SubmitValues } from '@/components/form';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from '@/components/ui/select';

import { LoaderCircle, RefreshCw, X } from '@lucide/vue';
import { useQuery } from '@tanstack/vue-query';
import {
  useTable,
  tableFeatures,
  rowPaginationFeature,
  rowSortingFeature,
  rowSelectionFeature,
  type RowSelectionState,
} from '@tanstack/vue-table';
import TableContent from './TableContent.vue';
import { readField, writeField } from '@/components/form/field-path';
import { inspectColumns, inspectRows } from './table-structure';
import { copySnapshot, snapshotKey } from '@/composables/state-snapshot';
import { useQueryRuntime } from '@/query/runtime';

import type {
  DataTableColumn,
  DataTableHandle,
  TableQuery,
  TableRequest,
  TableSort,
  TableCommandOutcome,
} from './types';
const props = withDefaults(
  defineProps<{
    tableId: string;
    query: (request: TableRequest<S, C>) => TableQuery<T>;
    columns: readonly DataTableColumn<T>[];
    searchFields?: readonly FormField<S>[];
    searchDefaults?: S;
    searchSummary?: boolean;
    queryContext?: C;
    queryEnabled?: boolean;
    selectable?: boolean;
    getRowId?: (row: T) => string | number;
    isRowSelectable?: (row: T) => boolean;
    // AI modified: structural options are opt-in; existing paginated tables keep their behavior.
    getChildren?: (row: T) => readonly T[] | undefined;
    getRowLabel?: (row: T) => string;
    paginated?: boolean;
    scrollHeight?: number;
    stickyHeader?: boolean;
    pageSize?: number;
    pageSizeOptions?: readonly number[];
  }>(),
  {
    queryEnabled: true,
    selectable: false,
    paginated: true,
    pageSize: 20,
    pageSizeOptions: () => [10, 20, 50, 100],
  },
);
defineSlots<{
  toolbar?: (scope: DataTableHandle<T>) => VNodeChild;
  waiting?: () => VNodeChild;
  'search-actions'?: () => VNodeChild;
  'row-detail'?: (scope: { row: T; collapse: () => void }) => VNodeChild;
  'error-actions'?: (scope: { focusResults: () => void; isFetching: boolean }) => VNodeChild;
  'result-summary'?: (scope: {
    search: S;
    records: readonly T[];
    selectedIds: readonly (string | number)[];
    hasAppliedSearch: boolean;
  }) => VNodeChild;
  [name: `cell-${string}`]: (scope: { row: T; value: unknown }) => VNodeChild;
}>();
const slots = useSlots();
const cellSlotNames = computed(() =>
  Object.keys(slots).filter((name): name is `cell-${string}` => name.startsWith('cell-')),
);
const runtime = useQueryRuntime();
const isVisible = shallowRef(true);
const searchRef = shallowRef<FormHandle | null>(null);
const summaryRef = useTemplateRef<HTMLElement>('searchSummary');
const searchConfig = { defaults: copySnapshot(props.searchDefaults ?? ({} as S)) };
const request = shallowRef<TableRequest<S, C>>({
  search: copySnapshot(searchConfig.defaults),
  context: copySnapshot(props.queryContext),
  page: 1,
  pageSize: props.pageSize,
  sort: null,
} as TableRequest<S, C>);
const selection = shallowRef<RowSelectionState>({});
let alive = true;
let command = 0;
const options = computed(() => props.query(copySnapshot(request.value)));
const enabled = computed(
  () =>
    Boolean(runtime.identity.value) &&
    isVisible.value &&
    props.queryEnabled &&
    options.value.enabled !== false,
);
const resource = useQuery(
  computed(() => ({ ...options.value, enabled: enabled.value, placeholderData: undefined })),
  runtime.client,
);
const records = computed(() => (enabled.value ? (resource.data.value?.records ?? []) : []));
const total = computed(() => (enabled.value ? (resource.data.value?.total ?? 0) : 0));
function rowId(row: T): string | number {
  const id: unknown = props.getRowId ? props.getRowId(row) : 'id' in row ? row.id : undefined;
  if (
    (typeof id !== 'string' && typeof id !== 'number') ||
    id === '' ||
    (typeof id === 'number' && !Number.isFinite(id))
  )
    throw new Error('表格行键缺失或非法');
  return id;
}
// AI modified: validate recursive structures once before selection or rendering can consume them.
const structure = computed(() => {
  try {
    return {
      ...inspectColumns(props.columns),
      rows: inspectRows(records.value, rowId, props.getChildren),
      error: '',
    };
  } catch (error) {
    return {
      leaves: [],
      levels: [],
      rows: [],
      error: error instanceof Error ? error.message : '表格契约错误',
    };
  }
});
const contractError = computed(() => structure.value.error);
const leafColumns = computed(() => structure.value.leaves);
const safeRecords = computed(() => structure.value.rows.map((row) => row.record));
const expandedIds = shallowRef<ReadonlySet<string>>(new Set());
const visibleRows = computed(() =>
  structure.value.rows.filter((row) => row.ancestors.every((id) => expandedIds.value.has(id))),
);
function toggleExpanded(id: string) {
  const next = new Set(expandedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expandedIds.value = next;
}
function expandAll() {
  expandedIds.value = new Set(
    structure.value.rows
      .filter((row) => row.hasChildren || slots['row-detail'])
      .map((row) => row.id),
  );
}
function collapseAll() {
  expandedIds.value = new Set();
}
const selectedRows = computed(() =>
  safeRecords.value.filter(
    (row) => selection.value[String(rowId(row))] && (props.isRowSelectable?.(row) ?? true),
  ),
);
const selectedIds = computed(() => selectedRows.value.map(rowId));
// AI modified: derive branch hints and toolbar availability from current legal rows, including hidden descendants.
const selectedDescendants = computed(() => {
  const counts = new Map<string, number>();
  const selected = new Set(selectedIds.value.map(String));
  for (const row of structure.value.rows)
    if (selected.has(row.id))
      for (const ancestor of row.ancestors) counts.set(ancestor, (counts.get(ancestor) ?? 0) + 1);
  return counts;
});
const canExpandAll = computed(
  () =>
    !isFetching.value &&
    structure.value.rows.some(
      (row) => (row.hasChildren || slots['row-detail']) && !expandedIds.value.has(row.id),
    ),
);
const canCollapseAll = computed(() => !isFetching.value && expandedIds.value.size > 0);
const columns = computed(() =>
  leafColumns.value.map((column) => ({
    id: column.id,
    header: column.title,
    accessorFn: (row: T) => cellValue(column, row),
    enableSorting: Boolean(column.sortField),
  })),
);
// AI modified: TanStack owns row/column mechanics while all query changes pass one coordinator.
const features = tableFeatures({ rowPaginationFeature, rowSortingFeature, rowSelectionFeature });
const table = useTable<typeof features, T>({
  features,
  columns,
  data: safeRecords,
  getRowId: (row) => String(rowId(row)),
  manualPagination: true,
  manualSorting: true,
  autoResetPageIndex: false,
  rowCount: total,
  enableRowSelection: (row) => props.selectable && (props.isRowSelectable?.(row.original) ?? true),
  state: computed(() => ({
    pagination: { pageIndex: request.value.page - 1, pageSize: request.value.pageSize },
    rowSelection: selection.value,
    sorting: request.value.sort
      ? [
          {
            id:
              leafColumns.value.find((column) => column.sortField === request.value.sort?.field)
                ?.id ?? '',
            desc: request.value.sort.direction === 'desc',
          },
        ]
      : [],
  })),
  onRowSelectionChange: (update) => {
    selection.value = typeof update === 'function' ? update(selection.value) : update;
  },
});
function cellValue(column: DataTableColumn<T>, row: T): unknown {
  return column.read ? column.read(row) : column.field ? row[column.field] : undefined;
}
function clearSelection(ids?: readonly (string | number)[]) {
  if (!ids) {
    selection.value = {};
    return;
  }
  const remaining = { ...selection.value };
  for (const id of ids) delete remaining[String(id)];
  selection.value = remaining;
}
function apply(patch: Partial<TableRequest<S, C>>) {
  command++;
  clearSelection();
  collapseAll();
  request.value = { ...request.value, ...copySnapshot(patch) };
}
async function waitForQuery(run: number, force = false): Promise<TableCommandOutcome> {
  await nextTick();
  if (!alive || !enabled.value) return { status: 'not-executed' };
  if (run !== command) return { status: 'superseded' };
  // AI modified: join the observer's new-key request instead of issuing a second fast request.
  if (force) await resource.refetch({ cancelRefetch: false });
  else if (resource.isFetching.value) {
    try {
      await runtime.client.fetchQuery(options.value);
    } catch {
      /* QueryCache owns final feedback. */
    }
  }
  if (!alive || !enabled.value) return { status: 'not-executed' };
  if (run !== command) return { status: 'superseded' };
  return { status: resource.isError.value ? 'failed' : 'success' };
}
async function applySearch(search: SubmitValues<S, readonly FormField<S>[]>) {
  const previousKey = snapshotKey(options.value.queryKey);
  apply({ search: copySnapshot(search) as S, page: 1 });
  const completed = await waitForQuery(
    command,
    previousKey === snapshotKey(options.value.queryKey),
  );
  // AI modified: an explicit repeated search reveals matches even when Query retains identical cached records.
  if (completed.status === 'success' && props.getChildren && hasAppliedSearch.value) expandAll();
  return completed;
}
async function submitSearch(): Promise<TableCommandOutcome> {
  if (!alive || !searchRef.value) return { status: 'not-executed' };
  const submitted = await searchRef.value.submit();
  if (submitted.status === 'success') return submitted.saved as TableCommandOutcome;
  return {
    status: submitted.status === 'validation-failed' ? 'validation-failed' : 'not-executed',
  };
}
async function resetSearch(): Promise<TableCommandOutcome> {
  const previousKey = snapshotKey(options.value.queryKey);
  if ((await searchRef.value?.reset())?.status === 'blocked') return { status: 'not-executed' };
  apply({ search: copySnapshot(searchConfig.defaults), page: 1 });
  return waitForQuery(command, previousKey === snapshotKey(options.value.queryKey));
}
async function refresh(): Promise<TableCommandOutcome> {
  if (!enabled.value) return { status: 'not-executed' };
  return waitForQuery(++command, true);
}
const isRetrying = shallowRef(false);
function focusResults() {
  tableViewport.value?.focus();
}
// AI modified: keep recovery controls mounted and return focus only if the user has not moved elsewhere.
async function retryRead(event: MouseEvent) {
  const trigger = event.currentTarget;
  if (!(trigger instanceof HTMLElement) || isFetching.value) return;
  isRetrying.value = true;
  const completed = await refresh();
  const shouldReturnFocus =
    document.activeElement === trigger || document.activeElement === document.body;
  isRetrying.value = false;
  await nextTick();
  if (!alive || !shouldReturnFocus) return;
  if (completed.status === 'failed') trigger.focus();
  else if (completed.status === 'success') focusResults();
}
// AI modified: pagination keeps its controls available while returning readers to the new page's start.
async function revealPageStart() {
  await nextTick();
  tableViewport.value?.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'auto' });
}
function goToPage(page: number) {
  apply({ page: Math.max(1, page) });
  void revealPageStart();
}
function setPageSize(size: unknown) {
  const pageSize = Number(size);
  if (props.pageSizeOptions.includes(pageSize)) {
    apply({ pageSize, page: 1 });
    void revealPageStart();
  }
}
// AI modified: taller filters can leave keyboard-focused table controls behind the sticky pager.
function revealTableFocus(event: FocusEvent) {
  const control = event.target;
  if (!(control instanceof HTMLElement) || !control.closest('table')) return;
  const footer = tableViewport.value
    ?.closest('[data-slot="table-results"]')
    ?.querySelector('[data-slot="table-pagination"]');
  if (!footer) return;
  const controlBounds = control.getBoundingClientRect();
  const footerBounds = footer.getBoundingClientRect();
  if (controlBounds.bottom > footerBounds.top && controlBounds.top < footerBounds.bottom)
    control.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
}
function sortColumn(column: DataTableColumn<T>) {
  if (!column.sortField) return;
  const prior = request.value.sort;
  const sort: TableSort | null =
    prior?.field !== column.sortField
      ? { field: column.sortField, direction: 'asc' }
      : prior.direction === 'asc'
        ? { field: column.sortField, direction: 'desc' }
        : null;
  apply({ sort, page: 1 });
}
watch(
  () => snapshotKey(props.queryContext),
  () => apply({ context: copySnapshot(props.queryContext) as C, page: 1 }),
  { flush: 'sync' },
);
watch(
  enabled,
  (allow) => {
    if (!allow) {
      command++;
      clearSelection();
      collapseAll();
    }
  },
  { flush: 'sync' },
);
watch(
  () => runtime.identity.value?.context,
  () => {
    apply({ page: 1 });
  },
);
watch(
  () => [resource.data.value, resource.dataUpdatedAt.value, resource.isFetching.value],
  () => {
    if (!enabled.value || resource.isFetching.value || resource.isError.value) return;
    selection.value = Object.fromEntries(selectedIds.value.map((id) => [String(id), true]));
  },
);
// AI modified: new searches reveal matching ancestor paths; refresh only retains still-valid expansion IDs.
let expandedQueryKey = '';
watch(records, () => {
  const ids = new Set(structure.value.rows.map((row) => row.id));
  expandedIds.value = new Set([...expandedIds.value].filter((id) => ids.has(id)));
  if (resource.data.value) {
    const queryKey = snapshotKey(options.value.queryKey);
    if (
      queryKey !== expandedQueryKey &&
      props.getChildren &&
      snapshotKey(request.value.search) !== snapshotKey(searchConfig.defaults)
    )
      expandAll();
    expandedQueryKey = queryKey;
  }
});
watch(contractError, (error) => {
  if (error) runtime.notify(error);
});
onActivated(() => {
  isVisible.value = true;
});
onDeactivated(() => {
  isVisible.value = false;
});
onBeforeUnmount(() => {
  alive = false;
  command++;
});
const isLoading = computed(() => enabled.value && resource.isLoading.value);
const isFetching = computed(() => enabled.value && resource.isFetching.value);
const error = computed(() => (enabled.value ? resource.error.value : null));
// AI modified: a failed initial read has unknown totals; a failed refresh can still describe its retained result.
const isPaginationUnavailable = computed(() => Boolean(error.value) && !resource.data.value);
// AI modified: remember geometry, not old query rows, so pending searches stay stable without showing stale data.
const tableViewport = useTemplateRef<HTMLElement>('tableViewport');
const loadingHeight = shallowRef(0);
const loadingRowCount = shallowRef(Math.min(props.pageSize, 10));
watch(isLoading, (loading) => {
  if (loading) loadingHeight.value = tableViewport.value?.getBoundingClientRect().height ?? 0;
});
watch(safeRecords, (rows) => {
  if (rows.length) loadingRowCount.value = rows.length;
});
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / request.value.pageSize)));
const firstRecord = computed(() =>
  safeRecords.value.length ? (request.value.page - 1) * request.value.pageSize + 1 : 0,
);
const lastRecord = computed(() =>
  safeRecords.value.length ? firstRecord.value + safeRecords.value.length - 1 : 0,
);
const hasAppliedSearch = computed(
  () => snapshotKey(request.value.search) !== snapshotKey(searchConfig.defaults),
);
// AI modified: summaries describe submitted conditions; drafts stay in SchemaForm until Search.
const searchConditions = computed(() =>
  (props.searchFields ?? []).flatMap((field) => {
    const current = readField(request.value.search, field.name);
    if (
      current === undefined ||
      snapshotKey(current) === snapshotKey(readField(searchConfig.defaults, field.name))
    )
      return [];
    return [
      {
        name: field.name,
        label: field.label,
        text: typeof current === 'boolean' ? (current ? '是' : '否') : String(current),
      },
    ];
  }),
);
async function removeSearchCondition(name: string, event: MouseEvent) {
  if (isFetching.value || !enabled.value) return;
  const search = copySnapshot(request.value.search);
  if (
    !writeField(search, name, readField(searchConfig.defaults, name)) ||
    !searchRef.value?.restoreField(name)
  )
    return;
  const trigger = event.currentTarget;
  const pending = applySearch(search as SubmitValues<S, readonly FormField<S>[]>);
  await nextTick();
  // AI modified: return focus to remaining conditions or the first field after a chip disappears.
  if (document.activeElement === trigger || document.activeElement === document.body) {
    if (searchConditions.value.length) summaryRef.value?.focus();
    else if (props.searchFields?.[0]) searchRef.value?.focusField(props.searchFields[0].name);
  }
  await pending;
}
defineExpose({
  canExpandAll,
  canCollapseAll,
  expandAll,
  collapseAll,
  refresh,
  submitSearch,
  resetSearch,
  clearSelection,
  selectedIds,
  selectedRows,
  isLoading,
  isFetching,
  error,
});
</script>
<template>
  <section :aria-label="tableId" class="flex flex-col gap-5">
    <SchemaForm
      class="table-search"
      v-if="searchFields?.length"
      :ref="(instance: unknown) => (searchRef = instance as FormHandle | null)"
      :initial-values="searchConfig.defaults"
      :fields="searchFields"
      :submit="applySearch"
      :protect-reset="false"
    >
      <template #actions="{ isDirty, isSubmitting }"
        ><div data-slot="table-search-actions" class="table-search-actions">
          <Button type="submit" :disabled="isSubmitting">查询</Button
          ><Button type="button" variant="outline" :disabled="isSubmitting" @click="resetSearch"
            >重置</Button
          ><slot name="search-actions" />
        </div>
        <!-- AI modified: show only actionable feedback; submitted conditions already have their own summary. -->
        <p
          v-show="isSubmitting || isDirty || error"
          role="status"
          data-slot="table-filter-status"
          class="col-span-full min-h-5 text-xs leading-5 text-muted-foreground"
        >
          {{
            isSubmitting
              ? '正在应用筛选…'
              : isDirty
                ? '条件已修改，查询后生效'
                : error
                  ? '查询未成功，请点击刷新重试'
                  : ''
          }}
        </p></template
      >
    </SchemaForm>
    <div
      v-if="searchSummary && searchConditions.length"
      ref="searchSummary"
      data-slot="table-search-summary"
      tabindex="-1"
      role="group"
      aria-label="查询条件摘要"
      class="flex flex-wrap items-center gap-2 text-xs focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span class="text-muted-foreground">{{
        isFetching || error ? '查询条件：' : '已应用：'
      }}</span>
      <Button
        v-for="condition in searchConditions"
        :key="condition.name"
        type="button"
        variant="outline"
        class="h-auto max-w-full whitespace-normal text-left"
        :disabled="isFetching || !enabled"
        :aria-label="`移除 ${condition.label}：${condition.text}`"
        @click="removeSearchCondition(condition.name, $event)"
      >
        <span class="min-w-0 break-all">{{ condition.label }}：{{ condition.text }}</span
        ><X class="size-3 shrink-0" aria-hidden="true" />
      </Button>
    </div>
    <div data-slot="table-toolbar" class="flex flex-wrap items-center justify-between gap-2">
      <slot
        name="toolbar"
        :selected-ids="selectedIds"
        :selected-rows="selectedRows"
        :refresh="refresh"
        :clear-selection="clearSelection"
        :submit-search="submitSearch"
        :reset-search="resetSearch"
        :is-loading="isLoading"
        :is-fetching="isFetching"
        :error="error"
        :expand-all="expandAll"
        :collapse-all="collapseAll"
        :can-expand-all="canExpandAll"
        :can-collapse-all="canCollapseAll"
      /><Button type="button" variant="outline" :disabled="!enabled || isFetching" @click="refresh"
        ><component
          :is="isFetching ? LoaderCircle : RefreshCw"
          class="size-4"
          :class="isFetching && 'animate-spin motion-reduce:animate-none'"
          aria-hidden="true"
        />刷新</Button
      >
      <!-- AI modified: loading announcements do not insert a new row above the table. -->
      <span role="status" class="sr-only">{{
        isLoading ? '正在加载列表…' : isFetching ? '正在刷新…' : ''
      }}</span>
    </div>
    <p v-if="!enabled" role="status"><slot name="waiting">请先满足查询条件。</slot></p>
    <p v-else-if="contractError" role="alert">{{ contractError }}</p>
    <!-- AI modified: contain sticky pagination within results so it cannot cover expanded search fields. -->
    <div v-else data-slot="table-results" class="relative flex min-w-0 flex-col gap-3">
      <!-- AI modified: keep pinned headers and cells below the page-level sticky pagination. -->
      <div
        ref="tableViewport"
        data-slot="table-viewport"
        class="relative isolate z-0 min-w-0 overflow-hidden focus-visible:outline-2 focus-visible:outline-ring"
        tabindex="-1"
        role="group"
        :aria-label="`${tableId}查询结果`"
        :aria-busy="isFetching"
        @focusin="revealTableFocus"
        :style="isLoading ? { minHeight: `${loadingHeight}px` } : undefined"
      >
        <TableContent
          :table-id="tableId"
          :scroll-reset-key="snapshotKey(request)"
          :leaves="leafColumns"
          :headings="structure.levels"
          :rows="visibleRows"
          :selected-ids="selectedIds"
          :expanded-ids="expandedIds"
          :selected-descendants="selectedDescendants"
          :selectable="selectable"
          :is-all-selected="table.getIsAllPageRowsSelected()"
          :has-selectable-rows="safeRecords.some((row) => isRowSelectable?.(row) ?? true)"
          :is-row-selectable="isRowSelectable"
          :get-row-label="getRowLabel"
          :is-tree="Boolean(getChildren)"
          :has-details="Boolean(slots['row-detail'])"
          :is-loading="isLoading && !isRetrying"
          :loading-row-count="loadingRowCount"
          :sort="request.sort"
          :scroll-height="scrollHeight"
          :sticky-header="stickyHeader"
          @sort="sortColumn"
          @select="(id, checked) => table.getRow(id).toggleSelected(checked)"
          @select-all="(checked) => table.toggleAllPageRowsSelected(checked)"
          @expand="toggleExpanded"
        >
          <template v-for="name in cellSlotNames" #[name]="scope"
            ><slot :name="name" v-bind="scope"
          /></template>
          <template v-if="slots['row-detail']" #row-detail="scope"
            ><slot name="row-detail" v-bind="scope"
          /></template>
        </TableContent>
        <!-- AI modified: empty and error recovery are centered in the visible area, outside horizontal table scrolling. -->
        <div
          v-if="(!isLoading || isRetrying) && !safeRecords.length"
          data-slot="table-state"
          class="flex min-h-40 flex-col items-center justify-center gap-3 px-4 py-6 text-center text-sm text-muted-foreground"
        >
          <p role="status">
            {{ isRetrying ? '正在重试列表…' : error ? '列表加载失败，请重试。' : '暂无结果' }}
          </p>
          <Button
            v-if="error || isRetrying"
            variant="outline"
            :disabled="isFetching"
            @click="retryRead"
            >{{ isRetrying ? '正在重试…' : '重试' }}</Button
          >
          <slot
            v-if="error || isRetrying"
            name="error-actions"
            :focus-results="focusResults"
            :is-fetching="isFetching"
          />
          <Button v-else-if="hasAppliedSearch" variant="outline" @click="resetSearch"
            >重置筛选</Button
          >
        </div>
      </div>
      <!-- AI modified: a sticky footer keeps long-page navigation reachable without covering the final row. -->
      <div
        v-if="paginated"
        data-slot="table-pagination"
        class="z-10 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card py-3"
        :class="(safeRecords.length > 0 || isLoading) && 'sticky bottom-0'"
      >
        <p role="status" class="min-h-10 text-xs leading-5 text-muted-foreground sm:min-h-5">
          <template v-if="isLoading">正在加载分页…</template>
          <template v-else-if="isPaginationUnavailable">分页信息暂不可用</template>
          <template v-else
            >共 {{ total }} 条 · 第 {{ request.page }} / {{ pageCount }} 页<br
              class="sm:hidden"
            /><span class="hidden sm:inline"> · </span
            ><span v-if="error">刷新失败，显示上次结果</span
            ><template v-else
              >{{ firstRecord }}–{{ lastRecord }} 条<span v-if="selectedIds.length">
                · 已选 {{ selectedIds.length }} 条</span
              ></template
            ></template
          >
        </p>
        <!-- AI modified: page controls wrap on narrow example and business pages instead of widening the canvas. -->
        <div class="flex flex-wrap items-center gap-2">
          <!-- AI modified: use the same styled popup for filters, demo states and pagination. -->
          <Select
            :disabled="isFetching || isPaginationUnavailable"
            :model-value="String(request.pageSize)"
            @update:model-value="setPageSize"
            ><SelectTrigger aria-label="每页条数" class="min-h-11 md:min-h-8"
              ><SelectValue /></SelectTrigger
            ><SelectContent position="popper" :collision-padding="8"
              ><SelectGroup
                ><SelectItem v-for="size in pageSizeOptions" :key="size" :value="String(size)"
                  >{{ size }} 条／页</SelectItem
                ></SelectGroup
              ></SelectContent
            ></Select
          ><Button
            variant="outline"
            :disabled="isFetching || isPaginationUnavailable || request.page <= 1"
            @click="goToPage(request.page - 1)"
            >上一页</Button
          ><Button
            variant="outline"
            :disabled="
              isFetching || isPaginationUnavailable || request.page * request.pageSize >= total
            "
            @click="goToPage(request.page + 1)"
            >下一页</Button
          >
        </div>
      </div>
      <p v-else role="status" class="text-xs text-muted-foreground">
        <template v-if="isLoading">正在加载节点…</template>
        <template v-else-if="isPaginationUnavailable">节点数量暂不可用</template>
        <slot
          v-else
          name="result-summary"
          :search="request.search"
          :records="safeRecords"
          :selected-ids="selectedIds"
          :has-applied-search="hasAppliedSearch"
          >共 {{ safeRecords.length }} 个节点 · 已选 {{ selectedIds.length }} 个</slot
        >
        <span v-if="error && !isPaginationUnavailable"> · 刷新失败，显示上次结果</span>
      </p>
    </div>
  </section>
</template>

<style scoped>
/* AI modified: query layouts follow available content width, shared by every table example. */
.table-search {
  container-type: inline-size;
}
.table-search :deep([data-slot='field-group']) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: end;
  gap: 12px 16px;
}
.table-search :deep([data-slot='field']) {
  min-width: 0;
  gap: 8px;
}
/* AI modified: center compact switches in the same control row as inputs and actions. */
.table-search :deep([data-slot='field-switch-control']) {
  min-height: 44px;
}
@media (min-width: 768px) {
  .table-search :deep([data-slot='field-switch-control']) {
    min-height: 32px;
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
/* AI modified: equal-width fields keep complete date ranges readable without a special column span. */
@container (min-width: 520px) {
  .table-search :deep([data-slot='field-group']) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container (min-width: 780px) {
  .table-search :deep([data-slot='field-group']) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@container (min-width: 520px) {
  .table-search-actions {
    grid-column: auto / -1;
    justify-content: flex-end;
  }
  .table-search-actions > :deep(button) {
    flex: none;
  }
}
@container (min-width: 1040px) {
  .table-search :deep([data-slot='field-group']) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
</style>
