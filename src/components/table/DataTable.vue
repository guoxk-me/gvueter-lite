<script
  setup
  lang="ts"
  generic="T extends object, S extends object = Record<string, never>, C = undefined"
>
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
import { type FormField, type FormHandle, type SubmitValues } from '@/components/form';
import { useTableFullscreen } from './use-table-fullscreen';
import TableContent from './TableContent.vue';
import TableColumnSettings from './TableColumnSettings.vue';
import TableBatchActions from './TableBatchActions.vue';
import TableExport from './TableExport.vue';
import TablePagination from './TablePagination.vue';
import TableSearchSummary from './TableSearchSummary.vue';
import { useColumnLayout } from './use-column-layout';
import { useTableRows } from './use-table-rows';
import { readField } from '@/components/form/field-path';
import { inspectColumns } from './table-structure';
import { copySnapshot, snapshotKey } from '@/composables/state-snapshot';
import { usePageRefresh } from '@/composables/use-tab-lifecycle';
import { useQueryRuntime } from '@/query/runtime';
import { useAppI18n } from '@/locales';
import type {
  DataTableColumn,
  DataTableHandle,
  TableDensity,
  DataTableProps,
  TableRequest,
  TableSort,
  TableCommandOutcome,
} from './types';
import TableToolbar from './TableToolbar.vue';
import TableSearchBar from './TableSearchBar.vue';
import TableEmptyErrorState from './TableEmptyErrorState.vue';
import { useTableSearchSummary } from './use-table-search-summary';
import { useTableExportReader } from './use-table-export-reader';
import { useTableRequest } from './use-table-request';
const props = withDefaults(defineProps<DataTableProps<T, S, C>>(), {
  queryEnabled: true,
  selectable: false,
  selectionBar: true,
  columnSettings: true,
  rowDraggable: false,
  showIndex: false,
  striped: false,
  bordered: false,
  highlightCurrentRow: false,
  defaultSearchCollapsed: false,
  collapsedVisibleCount: 3,
  exportable: true,
  paginated: true,
  stickyHeader: undefined,
  pageSize: 20,
  pageSizeOptions: () => [10, 20, 50, 100],
});
const emit = defineEmits<{
  rowMove: [fromId: string, toId: string, orderedIds: readonly string[]];
  rowClick: [row: T, event: MouseEvent];
  rowDblclick: [row: T, event: MouseEvent];
  'update:currentRowId': [id: string | number | null];
}>();
defineSlots<{
  toolbar?: (scope: DataTableHandle<T> & { search: S }) => VNodeChild;
  'header-tabs'?: () => VNodeChild;
  waiting?: () => VNodeChild;
  empty?: (scope: {
    hasAppliedSearch: boolean;
    resetSearch: () => Promise<TableCommandOutcome>;
  }) => VNodeChild;
  'search-actions'?: () => VNodeChild;
  'row-detail'?: (scope: { row: T; collapse: () => void }) => VNodeChild;
  'row-context-menu'?: (scope: { row: T }) => VNodeChild;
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
const { t } = useAppI18n();
const isVisible = shallowRef(true);
const searchRef = shallowRef<FormHandle | null>(null);
const sectionRef = useTemplateRef<HTMLElement>('tableSection');
const summaryRef = useTemplateRef<{ focus: () => void }>('searchSummary');
const accessibleLabel = computed(() => props.label || props.tableId);

const internalCurrentRowId = shallowRef<string | number | null>(null);
const activeCurrentRowId = computed(() =>
  props.currentRowId !== undefined ? props.currentRowId : internalCurrentRowId.value,
);
let alive = true;
let command = 0;
let initialFormSynced = false;
const {
  searchConfig,
  mergeSyncedSearch,
  request,
  options,
  canRead,
  enabled,
  resource,
  records,
  total,
  updateRequest,
  waitForQuery,
} = useTableRequest<T, S, C>(
  props,
  runtime,
  isVisible,
  () => alive,
  () => command,
);
watch(searchRef, (form) => {
  if (!form || initialFormSynced || !props.urlSync) return;
  initialFormSynced = true;
  for (const key of props.urlSync.syncedSearchKeys) {
    const current = readField(request.value.search, key);
    if (current !== undefined) form.syncField(key, current);
  }
});
// AI modified: validate the source before applying saved visibility so a hidden column cannot mask an invalid definition.
const columnDefinitions = computed(() => {
  try {
    return { ...inspectColumns(props.columns), error: '' };
  } catch (error) {
    return {
      leaves: [],
      levels: [],
      error: error instanceof Error ? error.message : t('table.errors.invalidColumns'),
    };
  }
});
const {
  presentation,
  density,
  hasOverrides,
  hasCustomWidths,
  hasPinnedColumns,
  setVisible,
  setAllVisible,
  setWidth,
  setFixed,
  setDensity,
  moveColumn,
  resetLayout: resetColumnLayout,
} = useColumnLayout(
  () => props.tableId,
  () => (columnDefinitions.value.error ? [] : props.columns),
  () => Boolean(props.getChildren),
  () => {
    // AI modified: prioritize the active UI locale's legacy label before falling back to other legacy IDs.
    const candidates: string[] = [];
    if (props.label && props.label !== props.tableId) candidates.push(props.label);
    for (const id of props.legacyTableIds ?? []) {
      if (id && id !== props.tableId && !candidates.includes(id)) candidates.push(id);
    }
    return candidates;
  },
);
const isSearchVisible = shallowRef(true);
const isSearchCollapsed = shallowRef(props.defaultSearchCollapsed);
const effectiveCollapsedCount = computed(() => Math.max(1, props.collapsedVisibleCount));
const canCollapseSearch = computed(
  () => (props.searchFields?.length ?? 0) > effectiveCollapsedCount.value,
);
const effectiveStickyHeader = computed(
  () => props.stickyHeader ?? Boolean(props.fillHeight || props.scrollHeight),
);
const { isFullscreen, toggleFullscreen, trapFullscreenFocus } = useTableFullscreen(sectionRef);
function revealInvalidSearchField(fieldName?: string) {
  if (!isSearchVisible.value) isSearchVisible.value = true;
  if (!isSearchCollapsed.value || !canCollapseSearch.value) return;
  const index = fieldName
    ? (props.searchFields?.findIndex((field) => field.name === fieldName) ?? -1)
    : -1;
  if (index < 0 || index >= effectiveCollapsedCount.value) {
    isSearchCollapsed.value = false;
  }
}
function resetLayout() {
  resetColumnLayout();
  resetRowOrder();
}
const columnSettingsMap = computed(
  () => new Map(presentation.value.settings.map((setting) => [setting.id, setting])),
);
const displayedColumns = computed(() =>
  props.columnSettings && hasOverrides.value
    ? inspectColumns(presentation.value.columns)
    : columnDefinitions.value,
);
const leafColumns = computed(() => columnDefinitions.value.leaves);
const treeColumnId = computed(() => (props.getChildren ? leafColumns.value[0]?.id : undefined));
const {
  rowId,
  contractError,
  safeRecords,
  hasSelectableRows,
  expandedIds,
  orderedRecords,
  visibleRows,
  moveRow,
  toggleExpanded,
  expandAll,
  collapseAll,
  selectedRows,
  selectedIds,
  selectedDescendants,
  canExpandAll,
  canCollapseAll,
  table,
  clearSelection,
  resetRowOrder,
  retainSelectedRows,
} = useTableRows<T, S, C>(props, {
  records,
  total,
  request,
  leafColumns,
  columnError: () => columnDefinitions.value.error,
  hasDetails: () => Boolean(slots['row-detail']),
  isFetching: () => enabled.value && resource.isFetching.value,
  hasData: () => Boolean(resource.data.value),
  queryKey: () => snapshotKey(options.value.queryKey),
  hasAppliedSearch: () => snapshotKey(request.value.search) !== snapshotKey(searchConfig.defaults),
  onMove: (fromId, toId, ids) => emit('rowMove', fromId, toId, ids),
});
function apply(patch: Partial<TableRequest<S, C>>, syncUrl = true) {
  command++;
  clearSelection();
  collapseAll();
  resetRowOrder();
  updateRequest(patch, syncUrl);
}
function handleRowClick(row: T, event: MouseEvent) {
  if (props.highlightCurrentRow) {
    const id = rowId(row);
    internalCurrentRowId.value = id;
    emit('update:currentRowId', id);
  }
  emit('rowClick', row, event);
}
function handleRowDblclick(row: T, event: MouseEvent) {
  emit('rowDblclick', row, event);
}
watch(
  () => props.urlSync?.externalVersion.value,
  () => {
    const adapter = props.urlSync;
    const external = adapter?.externalState.value;
    if (!adapter || !external) return;
    const nextSearch = mergeSyncedSearch(
      request.value.search,
      external.search,
      adapter.syncedSearchKeys,
    );
    const searchChanged = snapshotKey(nextSearch) !== snapshotKey(request.value.search);
    apply(
      {
        search: nextSearch,
        page: external.page ?? (searchChanged ? 1 : request.value.page),
        pageSize: external.pageSize ?? request.value.pageSize,
        sort: external.sort !== undefined ? external.sort : request.value.sort,
      },
      false,
    );
    for (const key of adapter.syncedSearchKeys) {
      const value = readField(nextSearch, key);
      if (value !== undefined) searchRef.value?.syncField(key, value);
    }
  },
);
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
// AI modified: tab refresh reuses the table request with its current filters and pagination.
usePageRefresh(refresh);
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
  // AI modified: fitted lists reset the inner scroller through scrollResetKey.
  if (props.fillHeight) return;
  await nextTick();
  tableViewport.value?.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'auto' });
}
function goToPage(page: number) {
  if (!Number.isInteger(page) || page < 1 || page > pageCount.value || page === request.value.page)
    return;
  apply({ page });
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
  // AI modified: moving a pointer-focused header before pointerup cancels its sort click.
  if (
    !(control instanceof HTMLElement) ||
    !control.matches(':focus-visible') ||
    !control.closest('table')
  )
    return;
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
  canRead,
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
    retainSelectedRows();
  },
);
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
// AI modified: only a successful current-page response can move a shortened list back into range.
watch([pageCount, () => resource.isFetching.value, () => resource.data.value, enabled], () => {
  if (
    props.paginated &&
    !contractError.value &&
    enabled.value &&
    resource.isSuccess.value &&
    !resource.isFetching.value &&
    request.value.page > pageCount.value
  ) {
    // AI modified: a reduced total also invalidates a previously fresh cached destination page.
    const destination = props.query({ ...copySnapshot(request.value), page: pageCount.value });
    void runtime.client.invalidateQueries({
      queryKey: destination.queryKey,
      exact: true,
      refetchType: 'none',
    });
    goToPage(pageCount.value);
  }
});
const firstRecord = computed(() =>
  safeRecords.value.length ? (request.value.page - 1) * request.value.pageSize + 1 : 0,
);
const lastRecord = computed(() =>
  safeRecords.value.length ? firstRecord.value + safeRecords.value.length - 1 : 0,
);
const {
  hasAppliedSearch,
  searchConditions,
  hiddenAppliedSearchCount,
  hasHiddenDraft,
  clearAllSearchConditions,
  removeSearchCondition,
} = useTableSearchSummary<S>({
  fields: () => props.searchFields,
  defaults: searchConfig.defaults,
  search: () => request.value.search,
  collapsedCount: () => effectiveCollapsedCount.value,
  canChange: () => enabled.value && !isFetching.value,
  form: searchRef,
  summary: summaryRef,
  resetSearch,
  applySearch,
});
// AI modified: export reads the submitted query without moving the page or submitting drafts.
const actionScope = computed(() =>
  snapshotKey([props.tableId, runtime.generation.value, enabled.value, options.value.queryKey]),
);
const readExportRows = useTableExportReader<T, S, C>({
  scope: () => actionScope.value,
  request: () => request.value,
  total: () => total.value,
  canRead: () => alive && enabled.value,
  query: (request) => props.query(request),
  rowId,
  children: () => props.getChildren,
});
function completeBatch(ids: readonly (string | number)[], label: string) {
  clearSelection(ids);
  runtime.notify(t('table.batch.actionSuccess', { label, count: ids.length }), 'success');
}
defineExpose({
  resetLayout,
  resetRowOrder,
  density,
  isFullscreen,
  setDensity: (next: TableDensity) => setDensity(next),
  toggleFullscreen,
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
  <section
    ref="tableSection"
    :aria-label="accessibleLabel"
    :role="isFullscreen ? 'dialog' : undefined"
    :aria-modal="isFullscreen || undefined"
    :tabindex="isFullscreen ? -1 : undefined"
    :data-fullscreen="isFullscreen || undefined"
    class="flex flex-col gap-4 px-1.5 pt-1.5 focus-visible:outline-none"
    :class="[
      (fillHeight || isFullscreen) && 'table-fill',
      isFullscreen && 'fixed inset-0 z-50 h-dvh bg-card p-4',
    ]"
    @keydown.tab="trapFullscreenFocus"
  >
    <div class="table-controls">
      <div v-if="slots['header-tabs']" data-slot="table-header-tabs" class="min-w-0">
        <slot name="header-tabs" />
      </div>
      <TableSearchBar
        v-if="searchFields?.length"
        v-show="isSearchVisible"
        :search-fields="searchFields"
        :defaults="searchConfig.defaults"
        :apply-search="applySearch"
        v-model:collapsed="isSearchCollapsed"
        :can-collapse-search="canCollapseSearch"
        :effective-collapsed-count="effectiveCollapsedCount"
        :hidden-applied-search-count="hiddenAppliedSearchCount"
        :has-hidden-draft="hasHiddenDraft"
        @form="searchRef = $event"
        @reset="resetSearch"
        @validation-failed="revealInvalidSearchField"
        ><template #search-actions><slot name="search-actions" /></template
      ></TableSearchBar>
      <TableSearchSummary
        v-if="searchSummary && searchConditions.length"
        ref="searchSummary"
        :conditions="searchConditions"
        :is-pending="Boolean(isFetching || error)"
        :disabled="isFetching || !enabled"
        @remove="removeSearchCondition"
        @clear-all="clearAllSearchConditions"
      />
      <TableToolbar
        :is-fullscreen="isFullscreen"
        :enabled="enabled"
        :is-loading="isLoading"
        :is-fetching="isFetching"
        @refresh="refresh"
        @toggle-fullscreen="toggleFullscreen"
      >
        <template #default>
          <slot
            name="toolbar"
            :search="request.search"
            :selected-ids="selectedIds"
            :selected-rows="selectedRows"
            :refresh="refresh"
            :clear-selection="clearSelection"
            :submit-search="submitSearch"
            :reset-search="resetSearch"
            :reset-layout="resetLayout"
            :reset-row-order="resetRowOrder"
            :density="density"
            :set-density="setDensity"
            :is-fullscreen="isFullscreen"
            :toggle-fullscreen="toggleFullscreen"
            :is-loading="isLoading"
            :is-fetching="isFetching"
            :error="error"
            :expand-all="expandAll"
            :collapse-all="collapseAll"
            :can-expand-all="canExpandAll"
            :can-collapse-all="canCollapseAll"
          /> </template
        ><template #controls>
          <template v-if="exportable">
            <TableExport
              :key="'export-' + actionScope"
              :table-id="tableId"
              :columns="displayedColumns.leaves"
              :records="orderedRecords"
              :selected="selectedRows"
              :selectable="selectable"
              :paginated="paginated"
              :total="total"
              :disabled="!enabled || isFetching || Boolean(error || contractError)"
              :read-all="readExportRows"
            />
            <span aria-hidden="true" class="mx-0.5 h-3.5 w-px bg-border/80" />
          </template>
          <template v-if="columnSettings || searchFields?.length">
            <TableColumnSettings
              :columns="
                columnSettings && presentation.settings.length > 1 ? presentation.settings : []
              "
              :has-overrides="hasOverrides"
              :density="density"
              :has-search="Boolean(searchFields?.length)"
              :search-visible="isSearchVisible"
              :is-fullscreen="isFullscreen"
              @visibility="setVisible"
              @visibility-all="setAllVisible"
              @width="setWidth"
              @fixed="setFixed"
              @density="setDensity"
              @toggle-search="isSearchVisible = !isSearchVisible"
              @toggle-fullscreen="toggleFullscreen"
              @move="moveColumn"
              @reset="resetLayout"
            />
            <span aria-hidden="true" class="mx-0.5 h-3.5 w-px bg-border/80" />
          </template> </template
      ></TableToolbar>
      <TableBatchActions
        v-if="selectable && selectionBar && enabled"
        :key="actionScope"
        :actions="batchActions"
        :selected="selectedRows"
        :paginated="paginated"
        :row-id="rowId"
        :disabled="isFetching || Boolean(contractError)"
        @completed="completeBatch"
        @clear="clearSelection()"
      />
    </div>
    <p v-if="!enabled" role="status">
      <slot name="waiting">{{ t('table.waiting') }}</slot>
    </p>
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
        :aria-label="t('table.regionLabel', { tableId: accessibleLabel })"
        :aria-busy="isFetching"
        @focusin="revealTableFocus"
        :style="isLoading && !fillHeight ? { minHeight: `${loadingHeight}px` } : undefined"
      >
        <TableContent
          :table-id="tableId"
          :table-label="accessibleLabel"
          :scroll-reset-key="snapshotKey(request)"
          :leaves="displayedColumns.leaves"
          :has-custom-widths="columnSettings && hasCustomWidths"
          :has-pinned-columns="hasPinnedColumns"
          :can-customize-columns="columnSettings && presentation.settings.length > 1"
          :column-settings-map="columnSettingsMap"
          :density="density"
          :empty-text="emptyText"
          :raw-records="safeRecords"
          :row-draggable="rowDraggable && !Boolean(getChildren)"
          :show-index="showIndex"
          :index-offset="paginated ? (request.page - 1) * request.pageSize : 0"
          :striped="striped"
          :bordered="bordered"
          :highlight-current-row="highlightCurrentRow"
          :current-row-id="activeCurrentRowId"
          :headings="displayedColumns.levels"
          :rows="visibleRows"
          :virtual-scroll="virtualScroll"
          :selected-ids="selectedIds"
          :expanded-ids="expandedIds"
          :selected-descendants="selectedDescendants"
          :selectable="selectable"
          :is-all-selected="table.getIsAllPageRowsSelected()"
          :has-selectable-rows="hasSelectableRows"
          :is-row-selectable="isRowSelectable"
          :get-row-label="getRowLabel"
          :is-tree="Boolean(getChildren)"
          :tree-column-id="treeColumnId"
          :paginated="paginated"
          :summary-label="summaryLabel"
          :has-details="Boolean(slots['row-detail'])"
          :is-loading="isLoading && !isRetrying"
          :loading-row-count="loadingRowCount"
          :sort="request.sort"
          :scroll-height="fillHeight ? undefined : scrollHeight"
          :sticky-header="effectiveStickyHeader"
          @sort="sortColumn"
          @move-column="moveColumn"
          @resize-column="setWidth"
          @pin-column="setFixed"
          @move-row="moveRow"
          @row-click="handleRowClick"
          @row-dblclick="handleRowDblclick"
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
          <template v-if="slots['row-context-menu']" #row-context-menu="scope"
            ><slot name="row-context-menu" v-bind="scope"
          /></template>
        </TableContent>
        <!-- AI modified: empty and error recovery are centered in the visible area, outside horizontal table scrolling. -->
        <TableEmptyErrorState
          v-if="(!isLoading || isRetrying) && !safeRecords.length"
          :has-error="Boolean(error)"
          :is-retrying="isRetrying"
          :error-role="errorRole"
          :is-fetching="isFetching"
          :has-applied-search="hasAppliedSearch"
          @retry="retryRead"
          @reset="resetSearch"
        >
          <template #error-actions
            ><slot name="error-actions" :focus-results="focusResults" :is-fetching="isFetching"
          /></template>
          <template v-if="slots.empty" #empty
            ><slot name="empty" :has-applied-search="hasAppliedSearch" :reset-search="resetSearch"
          /></template>
        </TableEmptyErrorState>
      </div>
      <TablePagination
        v-if="paginated"
        :page="request.page"
        :page-size="request.pageSize"
        :page-count="pageCount"
        :page-size-options="pageSizeOptions"
        :total="total"
        :first-record="firstRecord"
        :last-record="lastRecord"
        :selected-count="selectedIds.length"
        :is-loading="isLoading"
        :is-fetching="isFetching"
        :is-unavailable="isPaginationUnavailable"
        :has-error="Boolean(error)"
        :sticky="!fillHeight && (safeRecords.length > 0 || isLoading)"
        @go-to-page="goToPage"
        @set-page-size="setPageSize"
      />
      <p v-else role="status" class="text-xs text-muted-foreground">
        <template v-if="isLoading">{{ t('table.tree.loadingNodes') }}</template>
        <template v-else-if="isPaginationUnavailable">{{
          t('table.tree.nodesUnavailable')
        }}</template>
        <slot
          v-else
          name="result-summary"
          :search="request.search"
          :records="safeRecords"
          :selected-ids="selectedIds"
          :has-applied-search="hasAppliedSearch"
          >{{
            t('table.tree.totalNodes', {
              total: safeRecords.length,
              selected: selectedIds.length,
            })
          }}</slot
        >
        <span v-if="error && !isPaginationUnavailable">
          · {{ t('table.pagination.refreshFailedLast') }}</span
        >
      </p>
    </div>
  </section>
</template>

<style scoped>
:global(html.table-fullscreen-open),
:global(html.table-fullscreen-open body) {
  overflow: hidden;
}
.table-controls {
  display: contents;
}
/* AI modified: flex layout allocates the space left by filters, tools and pagination at their current sizes. */
.table-fill {
  min-height: 0;
  height: 100%;
  overflow: auto;
  container: fitted-table / size;
  flex: 1 1 0%;
}
.table-fill > .table-controls {
  display: flex;
  flex-direction: column;
  gap: inherit;
  min-height: 3.5rem;
  max-height: 50%;
  overflow: auto;
  padding: 4px 6px;
}
.table-fill > .table-controls > * {
  flex-shrink: 0;
}
/* AI modified: let tall filters shrink before the scroll region loses its last visible row. */
.table-fill [data-slot='table-results'] {
  flex: 1 0 auto;
  padding-inline: 6px;
}
.table-fill [data-slot='table-viewport'] {
  container: fitted-rows / size;
  flex: 1 0 10rem;
  display: flex;
  flex-direction: column;
}
.table-fill :deep([data-slot='table-container']) {
  min-height: 0;
  flex: 1;
}
.table-fill [data-slot='table-pagination'] {
  flex-shrink: 0;
}
/* AI modified: a short landscape viewport still needs room to scroll rows past the header. */
@container fitted-table (max-height: 20rem) {
  .table-fill [data-slot='table-viewport'] {
    flex-basis: 3.5rem;
  }
  .table-fill [data-slot='table-results'] {
    gap: 4px;
  }
}
@container fitted-rows (max-height: 8rem) {
  .table-fill :deep(thead.sticky) {
    position: static;
  }
  .table-fill :deep([data-slot='table-scroll-hint']) {
    display: none;
  }
}
/* AI modified: empty/error actions share the remaining space with the header on short screens. */
.table-fill [data-slot='table-viewport']:has([data-slot='table-state']) {
  overflow-y: auto;
}
.table-fill
  [data-slot='table-viewport']:has([data-slot='table-state'])
  :deep([data-slot='table-container']) {
  flex: none;
}
.table-fill [data-slot='table-state'] {
  flex: 1 0 auto;
  min-height: 0;
}
</style>
