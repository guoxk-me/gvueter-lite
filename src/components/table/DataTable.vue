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

import {
  SchemaForm,
  type FormField,
  type FormHandle,
  type NumberRangeValue,
  type SubmitValues,
} from '@/components/form';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from '@/components/ui/select';

import { ChevronDown, ChevronUp, LoaderCircle, Minimize2, RefreshCw, X } from '@lucide/vue';
import { useEventListener, useMediaQuery } from '@vueuse/core';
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
import TableColumnSettings from './TableColumnSettings.vue';
import TableBatchActions from './TableBatchActions.vue';
import TableExport from './TableExport.vue';
import TablePageJump from './TablePageJump.vue';
import { useColumnLayout } from './use-column-layout';
import { readField, writeField } from '@/components/form/field-path';
import { inspectColumns, inspectRows } from './table-structure';
import { copySnapshot, snapshotKey } from '@/composables/state-snapshot';
import { useQueryRuntime } from '@/query/runtime';
import { useAppI18n } from '@/locales';

import type {
  DataTableColumn,
  DataTableHandle,
  TableDensity,
  TableQuery,
  TableRequest,
  TableSort,
  TableBatchAction,
  TableCommandOutcome,
  TableUrlSyncAdapter,
} from './types';
const props = withDefaults(
  defineProps<{
    tableId: string;
    query: (request: TableRequest<S, C>) => TableQuery<T>;
    columns: readonly DataTableColumn<T>[];
    searchFields?: readonly FormField<S>[];
    searchDefaults?: S;
    searchSummary?: boolean;
    defaultSearchCollapsed?: boolean;
    collapsedVisibleCount?: number;
    emptyText?: string;
    queryContext?: C;
    queryEnabled?: boolean;
    selectable?: boolean;
    selectionBar?: boolean;
    columnSettings?: boolean;
    rowDraggable?: boolean;
    showIndex?: boolean;
    striped?: boolean;
    bordered?: boolean;
    highlightCurrentRow?: boolean;
    currentRowId?: string | number | null;
    exportable?: boolean;
    batchActions?: readonly TableBatchAction<T>[];
    urlSync?: TableUrlSyncAdapter<S>;
    getRowId?: (row: T) => string | number;
    isRowSelectable?: (row: T) => boolean;
    // AI modified: structural options are opt-in; existing paginated tables keep their behavior.
    getChildren?: (row: T) => readonly T[] | undefined;
    getRowLabel?: (row: T) => string;
    paginated?: boolean;
    fillHeight?: boolean;
    scrollHeight?: number;
    stickyHeader?: boolean;
    pageSize?: number;
    pageSizeOptions?: readonly number[];
  }>(),
  {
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
  },
);
const emit = defineEmits<{
  rowMove: [fromId: string, toId: string, orderedIds: readonly string[]];
  rowClick: [row: T, event: MouseEvent];
  rowDblclick: [row: T, event: MouseEvent];
  'update:currentRowId': [id: string | number | null];
}>();
defineSlots<{
  toolbar?: (scope: DataTableHandle<T>) => VNodeChild;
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
const { t, locale } = useAppI18n();
const isVisible = shallowRef(true);
const searchRef = shallowRef<FormHandle | null>(null);
const summaryRef = useTemplateRef<HTMLElement>('searchSummary');
const searchConfig = { defaults: copySnapshot(props.searchDefaults ?? ({} as S)) };
function mergeSyncedSearch(base: S, incoming?: Partial<S>, allowedKeys?: readonly string[]): S {
  const next = copySnapshot(base);
  if (!incoming) return next;
  const keys = allowedKeys ?? Object.keys(incoming);
  for (const key of keys) {
    const value = readField(incoming, key);
    if (value !== undefined) writeField(next, key, value);
  }
  return next;
}
const initialUrlState = props.urlSync?.initialState;
const request = shallowRef<TableRequest<S, C>>({
  search: mergeSyncedSearch(
    searchConfig.defaults,
    initialUrlState?.search,
    props.urlSync?.syncedSearchKeys,
  ),
  context: copySnapshot(props.queryContext),
  page: initialUrlState?.page ?? 1,
  pageSize: initialUrlState?.pageSize ?? props.pageSize,
  sort: initialUrlState?.sort ? copySnapshot(initialUrlState.sort) : null,
} as TableRequest<S, C>);
const selection = shallowRef<RowSelectionState>({});
const internalCurrentRowId = shallowRef<string | number | null>(null);
const activeCurrentRowId = computed(() =>
  props.currentRowId !== undefined ? props.currentRowId : internalCurrentRowId.value,
);
let alive = true;
let command = 0;
let initialFormSynced = false;
watch(searchRef, (form) => {
  if (!form || initialFormSynced || !props.urlSync) return;
  initialFormSynced = true;
  for (const key of props.urlSync.syncedSearchKeys) {
    const current = readField(request.value.search, key);
    if (current !== undefined) form.syncField(key, current);
  }
});
const options = computed(() => props.query(copySnapshot(request.value)));
const enabled = computed(
  () =>
    Boolean(runtime.identity.value) &&
    isVisible.value &&
    props.queryEnabled &&
    (!props.urlSync || props.urlSync.ready.value) &&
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
    throw new Error(t('table.errors.missingRowKey'));
  return id;
}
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
);
const isSearchVisible = shallowRef(true);
const isSearchCollapsed = shallowRef(props.defaultSearchCollapsed);
const effectiveCollapsedCount = computed(() => Math.max(1, props.collapsedVisibleCount));
const canCollapseSearch = computed(
  () => (props.searchFields?.length ?? 0) > effectiveCollapsedCount.value,
);
const isFullscreen = shallowRef(false);
const effectiveStickyHeader = computed(
  () => props.stickyHeader ?? Boolean(props.fillHeight || props.scrollHeight),
);
function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value;
}
useEventListener('keydown', (event: KeyboardEvent) => {
  if (
    event.key === 'Escape' &&
    isFullscreen.value &&
    !document.querySelector('[role="dialog"], [role="listbox"]')
  ) {
    isFullscreen.value = false;
  }
});
const customRowOrder = shallowRef<readonly string[]>([]);
function resetRowOrder() {
  customRowOrder.value = [];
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
const structure = computed(() => {
  try {
    return { rows: inspectRows(records.value, rowId, props.getChildren), error: '' };
  } catch (error) {
    return {
      rows: [],
      error: error instanceof Error ? error.message : t('table.errors.invalidRows'),
    };
  }
});
const contractError = computed(() => columnDefinitions.value.error || structure.value.error);
const leafColumns = computed(() => columnDefinitions.value.leaves);
const safeRecords = computed(() =>
  contractError.value ? [] : structure.value.rows.map((row) => row.record),
);
const expandedIds = shallowRef<ReadonlySet<string>>(new Set());
const orderedRows = computed(() => {
  const base = structure.value.rows;
  if (!props.rowDraggable || props.getChildren || !customRowOrder.value.length) return base;
  const rank = new Map(customRowOrder.value.map((id, index) => [id, index]));
  return [...base].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
});
const visibleRows = computed(() =>
  orderedRows.value.filter((row) => row.ancestors.every((id) => expandedIds.value.has(id))),
);
function moveRow(fromId: string, toId: string) {
  if (!props.rowDraggable || props.getChildren || fromId === toId) return;
  const ids = visibleRows.value.map((row) => row.id);
  const fromIndex = ids.indexOf(fromId);
  const toIndex = ids.indexOf(toId);
  if (fromIndex < 0 || toIndex < 0) return;
  const next = ids.filter((id) => id !== fromId);
  next.splice(toIndex, 0, fromId);
  customRowOrder.value = next;
  emit('rowMove', fromId, toId, next);
}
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
function apply(patch: Partial<TableRequest<S, C>>, syncUrl = true) {
  command++;
  clearSelection();
  collapseAll();
  resetRowOrder();
  const next = { ...request.value, ...copySnapshot(patch) };
  request.value = next;
  if (syncUrl && props.urlSync) {
    props.urlSync.write({
      search: copySnapshot(next.search),
      page: next.page,
      pageSize: next.pageSize,
      sort: next.sort ? copySnapshot(next.sort) : null,
    });
  }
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
const isWidePager = useMediaQuery('(min-width: 640px)');
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / request.value.pageSize)));
type PageItem = number | 'ellipsis-start' | 'ellipsis-end';
const visiblePageItems = computed<PageItem[]>(() => {
  const count = pageCount.value;
  const current = request.value.page;
  if (count <= 5) return Array.from({ length: count }, (_, idx) => idx + 1);
  if (current <= 3) return [1, 2, 3, 4, 'ellipsis-end', count];
  if (current >= count - 2) return [1, 'ellipsis-start', count - 3, count - 2, count - 1, count];
  return [1, 'ellipsis-start', current - 1, current, current + 1, 'ellipsis-end', count];
});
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
const hasAppliedSearch = computed(
  () => snapshotKey(request.value.search) !== snapshotKey(searchConfig.defaults),
);
function isNumberRangeValue(value: unknown): value is NumberRangeValue {
  return typeof value === 'object' && value !== null && 'min' in value && 'max' in value;
}
// AI modified: summaries describe submitted conditions and translate select, date-range and number-range values into localized text.
function formatSearchConditionText(field: FormField<S>, current: unknown): string {
  if (typeof current === 'boolean') return current ? t('common.yes') : t('common.no');
  if (field.control === 'select') {
    const separator = field.props.separator ?? '、';
    const labelMap = new Map(
      field.props.options.map((option) =>
        typeof option === 'string' ? [option, option] : [option.value, option.label],
      ),
    );
    const items = Array.isArray(current)
      ? current.map(String)
      : field.props.multiple && typeof current === 'string'
        ? current.split(separator).filter(Boolean)
        : [String(current)];
    return items.map((item) => labelMap.get(item) ?? item).join(t('common.separator'));
  }
  if (field.control === 'date-range' && typeof current === 'string') {
    const [start, end] = current.split(' 至 ');
    if (start && end) return `${start}${t('form.date.rangeSeparator')}${end}`;
    return current;
  }
  if (field.control === 'number-range' && isNumberRangeValue(current)) {
    const formatter = new Intl.NumberFormat(locale.value);
    const prefix = field.props?.prefix ?? '';
    const suffix = field.props?.suffix ?? '';
    const formatBound = (value: number) => `${prefix}${formatter.format(value)}${suffix}`;
    if (current.min !== null && current.max !== null) {
      return `${formatBound(current.min)} ${t('form.numberRange.separator')} ${formatBound(current.max)}`;
    }
    if (current.min !== null) {
      return t('form.numberRange.atLeast', { value: formatBound(current.min) });
    }
    if (current.max !== null) {
      return t('form.numberRange.atMost', { value: formatBound(current.max) });
    }
    return '';
  }
  if (Array.isArray(current)) return current.map(String).join(t('common.separator'));
  return String(current);
}
const searchConditions = computed(() =>
  (props.searchFields ?? []).flatMap((field, fieldIndex) => {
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
        fieldIndex,
        text: formatSearchConditionText(field, current),
      },
    ];
  }),
);
const hiddenAppliedSearchCount = computed(
  () =>
    searchConditions.value.filter(
      (condition) => condition.fieldIndex >= effectiveCollapsedCount.value,
    ).length,
);
function hasHiddenDraft(dirtyFieldNames: readonly string[]): boolean {
  if (!dirtyFieldNames.length || !props.searchFields?.length) return false;
  const dirtySet = new Set(dirtyFieldNames);
  return props.searchFields.some(
    (field, index) => index >= effectiveCollapsedCount.value && dirtySet.has(field.name),
  );
}
async function clearAllSearchConditions(event: MouseEvent) {
  if (isFetching.value || !enabled.value) return;
  const trigger = event.currentTarget;
  const pending = resetSearch();
  await nextTick();
  if (
    (document.activeElement === trigger || document.activeElement === document.body) &&
    props.searchFields?.[0]
  ) {
    searchRef.value?.focusField(props.searchFields[0].name);
  }
  await pending;
}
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
// AI modified: export reads the submitted query without moving the page or submitting drafts.
const actionScope = computed(() =>
  snapshotKey([props.tableId, runtime.generation.value, enabled.value, options.value.queryKey]),
);
async function readExportRows(
  signal: AbortSignal,
  onProgress?: (progress: {
    loaded: number;
    total: number;
    page: number;
    pageCount: number;
  }) => void,
): Promise<readonly T[]> {
  const scope = actionScope.value;
  const snapshot = copySnapshot(request.value);
  const expected = total.value;
  const totalPages = Math.max(1, Math.ceil(expected / snapshot.pageSize));
  const exported: T[] = [];
  const ids = new Set<string>();
  function checkScope() {
    signal.throwIfAborted();
    if (!alive || !enabled.value || actionScope.value !== scope)
      throw new Error(t('table.errors.queryChangedReexport'));
  }
  for (let page = 1; exported.length < expected; page++) {
    checkScope();
    onProgress?.({ loaded: exported.length, total: expected, page, pageCount: totalPages });
    const source = props.query({ ...snapshot, page });
    if (source.enabled === false) throw new Error(t('table.errors.queryUnavailable'));
    const response = await runtime.client.fetchQuery({ ...source, staleTime: 0 });
    checkScope();
    if (
      response.total !== expected ||
      response.records.length !== Math.min(snapshot.pageSize, expected - exported.length)
    )
      throw new Error(t('table.errors.listChangedReexport'));
    for (const row of response.records) {
      const id = String(rowId(row));
      if (ids.has(id)) throw new Error(t('table.errors.listChangedReexport'));
      ids.add(id);
      exported.push(row);
    }
    onProgress?.({ loaded: exported.length, total: expected, page, pageCount: totalPages });
  }
  return props.getChildren
    ? inspectRows(exported, rowId, props.getChildren).map((row) => row.record)
    : exported;
}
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
    :aria-label="tableId"
    :data-fullscreen="isFullscreen || undefined"
    class="flex flex-col gap-4 px-1.5 pt-1.5"
    :class="[
      (fillHeight || isFullscreen) && 'table-fill',
      isFullscreen && 'fixed inset-0 z-50 h-dvh bg-card p-4',
    ]"
  >
    <div class="table-controls">
      <div v-if="slots['header-tabs']" data-slot="table-header-tabs" class="min-w-0">
        <slot name="header-tabs" />
      </div>
      <SchemaForm
        v-if="searchFields?.length"
        v-show="isSearchVisible"
        class="table-search"
        :class="canCollapseSearch && isSearchCollapsed && 'table-search-collapsed'"
        :ref="(instance: unknown) => (searchRef = instance as FormHandle | null)"
        :initial-values="searchConfig.defaults"
        :fields="searchFields"
        :submit="applySearch"
        :protect-reset="false"
        :collapsed-count="canCollapseSearch ? effectiveCollapsedCount : undefined"
        default-clearable
      >
        <template #actions="{ isSubmitting, isDirty, dirtyFieldNames }"
          ><div data-slot="table-search-actions" class="table-search-actions">
            <Button
              type="submit"
              class="shadow-[0_1px_2px_rgba(109,90,236,0.22)]"
              :data-dirty="isDirty || undefined"
              :title="isDirty ? t('table.pendingFilterChanges') : undefined"
              :disabled="isSubmitting"
              >{{ t('table.search')
              }}<span
                v-if="isDirty"
                data-slot="search-dirty-indicator"
                aria-hidden="true"
                class="ml-1 inline-block size-1.5 rounded-full bg-primary-foreground/90"
              /> </Button
            ><Button
              type="button"
              variant="outline"
              :disabled="isSubmitting"
              @click="resetSearch"
              >{{ t('table.reset') }}</Button
            ><Button
              v-if="canCollapseSearch"
              data-slot="table-search-collapse-toggle"
              type="button"
              variant="ghost"
              class="gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              :aria-expanded="!isSearchCollapsed"
              @click="isSearchCollapsed = !isSearchCollapsed"
            >
              {{
                isSearchCollapsed
                  ? hiddenAppliedSearchCount > 0
                    ? t('table.expandWithCount', { count: hiddenAppliedSearchCount })
                    : hasHiddenDraft(dirtyFieldNames)
                      ? t('table.expandWithDraft')
                      : t('table.expand')
                  : t('table.collapse')
              }}<component
                :is="isSearchCollapsed ? ChevronDown : ChevronUp"
                class="size-3.5"
                aria-hidden="true"
              /> </Button
            ><slot name="search-actions" />
          </div>
          <!-- AI modified: draft edits stay silent until the user submits the query. -->
        </template>
      </SchemaForm>
      <div
        v-if="searchSummary && searchConditions.length"
        ref="searchSummary"
        data-slot="table-search-summary"
        tabindex="-1"
        role="group"
        :aria-label="t('table.searchSummaryLabel')"
        class="flex flex-wrap items-center gap-2 text-xs focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span class="text-muted-foreground">{{
          isFetching || error ? t('table.activeFilters') : t('table.appliedFilters')
        }}</span>
        <Button
          v-for="condition in searchConditions"
          :key="condition.name"
          data-slot="table-search-chip"
          type="button"
          variant="ghost"
          class="h-auto max-w-full rounded-md bg-accent px-2.5 py-1 text-xs font-medium whitespace-normal text-left text-accent-foreground hover:bg-primary/15 hover:text-accent-foreground"
          :disabled="isFetching || !enabled"
          :aria-label="
            t('table.removeFilterLabel', { label: condition.label, text: condition.text })
          "
          @click="removeSearchCondition(condition.name, $event)"
        >
          <span class="min-w-0 break-all">{{
            t('table.filterChip', { label: condition.label, text: condition.text })
          }}</span
          ><X class="size-3 shrink-0 opacity-70" aria-hidden="true" />
        </Button>
        <Button
          v-if="searchConditions.length >= 2"
          data-slot="table-search-clear-all"
          type="button"
          variant="ghost"
          class="h-auto rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
          :disabled="isFetching || !enabled"
          @click="clearAllSearchConditions"
          >{{ t('table.clearAllFilters') }}</Button
        >
      </div>
      <div data-slot="table-toolbar" class="flex flex-wrap items-center justify-between gap-2">
        <div data-slot="table-toolbar-left" class="flex max-w-full flex-wrap items-center gap-2.5">
          <slot
            name="toolbar"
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
          />
        </div>
        <div
          data-slot="table-toolbar-right"
          class="inline-flex shrink-0 flex-wrap items-center rounded-lg bg-secondary/80 p-0.5"
        >
          <template v-if="isFullscreen">
            <Button
              type="button"
              variant="ghost"
              class="h-11 gap-1.5 rounded-md px-2.5 text-xs font-medium text-accent-foreground hover:bg-card hover:text-accent-foreground hover:shadow-2xs md:h-7"
              :aria-label="t('table.exitFullscreen')"
              :title="t('table.exitFullscreenTitle')"
              @click="toggleFullscreen"
            >
              <Minimize2 class="size-3.5" aria-hidden="true" />{{ t('table.exitFullscreen') }}
            </Button>
            <span aria-hidden="true" class="mx-0.5 h-3.5 w-px bg-border/80" />
          </template>
          <template v-if="exportable">
            <TableExport
              :key="'export-' + actionScope"
              :table-id="tableId"
              :columns="displayedColumns.leaves"
              :records="safeRecords"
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
          </template>
          <Button
            type="button"
            variant="ghost"
            class="h-11 gap-1.5 rounded-md px-2.5 text-xs font-medium text-foreground/80 hover:bg-card hover:text-foreground hover:shadow-2xs md:h-7"
            :disabled="!enabled || isFetching"
            @click="refresh"
            ><component
              :is="isFetching ? LoaderCircle : RefreshCw"
              class="size-3.5"
              :class="isFetching && 'animate-spin motion-reduce:animate-none'"
              aria-hidden="true"
            />{{ t('table.refresh') }}</Button
          >
        </div>
        <!-- AI modified: loading announcements do not insert a new row above the table. -->
        <span role="status" class="sr-only">{{
          isLoading ? t('table.loadingList') : isFetching ? t('table.refreshing') : ''
        }}</span>
      </div>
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
        :aria-label="t('table.regionLabel', { tableId })"
        :aria-busy="isFetching"
        @focusin="revealTableFocus"
        :style="isLoading && !fillHeight ? { minHeight: `${loadingHeight}px` } : undefined"
      >
        <TableContent
          :table-id="tableId"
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
        <div
          v-if="(!isLoading || isRetrying) && !safeRecords.length"
          data-slot="table-state"
          class="flex min-h-40 flex-col items-center justify-center gap-3 px-4 py-6 text-center text-sm text-muted-foreground"
        >
          <template v-if="error || isRetrying">
            <p role="status">
              {{ isRetrying ? t('table.retryingList') : t('table.loadFailed') }}
            </p>
            <Button variant="outline" :disabled="isFetching" @click="retryRead">{{
              isRetrying ? t('table.retrying') : t('common.retry')
            }}</Button>
            <slot name="error-actions" :focus-results="focusResults" :is-fetching="isFetching" />
          </template>
          <slot
            v-else-if="slots.empty"
            name="empty"
            :has-applied-search="hasAppliedSearch"
            :reset-search="resetSearch"
          />
          <template v-else>
            <p role="status">{{ t('table.empty') }}</p>
            <Button v-if="hasAppliedSearch" variant="outline" @click="resetSearch">{{
              t('table.resetFilters')
            }}</Button>
          </template>
        </div>
      </div>
      <!-- AI modified: a sticky footer keeps long-page navigation reachable without covering the final row. -->
      <div
        v-if="paginated"
        data-slot="table-pagination"
        class="z-10 flex flex-wrap items-center justify-between gap-2 border-t border-border/45 bg-card py-3"
        :class="!fillHeight && (safeRecords.length > 0 || isLoading) && 'sticky bottom-0'"
      >
        <p role="status" class="min-h-10 text-xs leading-5 text-muted-foreground sm:min-h-5">
          <template v-if="isLoading">{{ t('table.pagination.loading') }}</template>
          <template v-else-if="isPaginationUnavailable">{{
            t('table.pagination.unavailable')
          }}</template>
          <template v-else
            >{{ t('table.pagination.totalRecords', { total }) }} ·
            <TablePageJump
              :page="request.page"
              :page-count="pageCount"
              :disabled="isFetching || isPaginationUnavailable"
              @navigate="goToPage"
            /><br class="sm:hidden" /><span class="hidden sm:inline"> · </span
            ><span v-if="error">{{ t('table.pagination.refreshFailedLast') }}</span
            ><template v-else
              >{{ t('table.pagination.range', { first: firstRecord, last: lastRecord })
              }}<span v-if="selectedIds.length">
                · {{ t('table.pagination.selectedInline', { count: selectedIds.length }) }}</span
              ></template
            ></template
          >
        </p>
        <!-- AI modified: page controls wrap on narrow example and business pages instead of widening the canvas. -->
        <div class="flex flex-wrap items-center gap-1.5">
          <!-- AI modified: use the same styled popup for filters, demo states and pagination. -->
          <Select
            :disabled="isFetching || isPaginationUnavailable"
            :model-value="String(request.pageSize)"
            @update:model-value="setPageSize"
            ><SelectTrigger
              :aria-label="t('table.pagination.pageSizeLabel')"
              class="min-h-11 md:min-h-8"
              ><SelectValue>{{
                t('table.pagination.pageSizeOption', { size: request.pageSize })
              }}</SelectValue></SelectTrigger
            ><SelectContent position="popper" :collision-padding="8"
              ><SelectGroup
                ><SelectItem v-for="size in pageSizeOptions" :key="size" :value="String(size)">{{
                  t('table.pagination.pageSizeOption', { size })
                }}</SelectItem></SelectGroup
              ></SelectContent
            ></Select
          ><Button
            variant="ghost"
            class="text-muted-foreground hover:bg-secondary hover:text-foreground"
            :disabled="isFetching || isPaginationUnavailable || request.page <= 1"
            @click="goToPage(request.page - 1)"
            >{{ t('table.pagination.prev') }}</Button
          >
          <div
            v-if="isWidePager"
            class="flex items-center gap-1"
            role="group"
            :aria-label="t('table.pagination.navLabel')"
          >
            <template v-for="item in visiblePageItems" :key="item">
              <span
                v-if="typeof item !== 'number'"
                data-slot="pagination-ellipsis"
                aria-hidden="true"
                class="px-1 text-xs text-muted-foreground select-none"
                >…</span
              >
              <Button
                v-else
                type="button"
                variant="ghost"
                size="sm"
                class="min-w-7 px-2 text-xs"
                :class="
                  item === request.page
                    ? 'bg-accent font-semibold text-accent-foreground hover:bg-accent'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                "
                :aria-label="t('table.pagination.pageNumberLabel', { page: item })"
                :aria-current="item === request.page ? 'page' : undefined"
                :disabled="isFetching || isPaginationUnavailable"
                @click="goToPage(item)"
                >{{ item }}</Button
              >
            </template>
          </div>
          <Button
            variant="ghost"
            class="text-muted-foreground hover:bg-secondary hover:text-foreground"
            :disabled="
              isFetching || isPaginationUnavailable || request.page * request.pageSize >= total
            "
            @click="goToPage(request.page + 1)"
            >{{ t('table.pagination.next') }}</Button
          >
        </div>
      </div>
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
/* AI modified: query layouts use compact inline-prefix fields matching the Soft Inset prototype. */
.table-search {
  container-type: inline-size;
}
.table-search-collapsed :deep([data-collapsed-field='true']) {
  display: none;
}
.table-search :deep([data-slot='field-group']) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
  gap: 10px 12px;
}
.table-search :deep([data-slot='field']) {
  min-width: 0;
  position: relative;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 8px;
  border-radius: 9px;
  background: color-mix(in srgb, var(--secondary) 88%, transparent);
  padding-inline: 12px 4px;
  transition:
    background-color 150ms ease,
    box-shadow 150ms ease;
}
.table-search :deep([data-slot='field']:hover) {
  background: var(--secondary);
}
.table-search :deep([data-slot='field']:focus-within) {
  background: var(--card);
  box-shadow:
    inset 0 0 0 1px color-mix(in srgb, var(--primary) 45%, transparent),
    0 0 0 3px color-mix(in srgb, var(--ring) 22%, transparent);
}
.table-search :deep([data-slot='field']:has([data-slot='field-switch-control']):focus-within) {
  background: var(--secondary);
  box-shadow: none;
}
.table-search :deep([data-slot='field-label']) {
  width: auto;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--muted-foreground);
  white-space: nowrap;
  user-select: none;
}
.table-search :deep([data-slot='field-label']::after) {
  content: '';
  display: inline-block;
  width: 1px;
  height: 12px;
  background: color-mix(in srgb, var(--foreground) 12%, transparent);
}
.table-search :deep([data-slot='field']:has([data-slot='field-switch-control'])) {
  width: fit-content;
  max-width: 100%;
  padding-right: 10px;
}
.table-search
  :deep(
    [data-slot='field']:has([data-slot='field-switch-control']) [data-slot='field-label']::after
  ) {
  display: none;
}
.table-search :deep([data-slot='field'] > :not([data-slot='field-label'])) {
  flex: 1 1 0%;
  min-width: 0;
}
.table-search :deep(input),
.table-search :deep([data-slot='select-trigger']),
.table-search :deep([data-date-trigger]) {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
  padding-inline: 2px 6px;
}
.table-search :deep([data-slot='field']:has([data-filter-kind='date-range'])) {
  padding-inline: 8px 2px;
  gap: 4px;
}
.table-search :deep([data-slot='field']:has([data-filter-kind='number-range'])) {
  padding-inline: 10px 4px;
  gap: 6px;
}
.table-search :deep(button[data-slot='field-clear']) {
  min-height: 24px;
}
.table-search
  :deep([data-slot='field']:has([data-filter-kind='date-range']) [data-slot='field-label']) {
  gap: 5px;
}
/* AI modified: center compact switches in the same control row as inputs and actions. */
.table-search :deep([data-slot='field-switch-control']) {
  flex: 0 0 auto;
  min-height: 44px;
  justify-content: flex-end;
  padding-left: 4px;
}
@media (min-width: 768px) {
  .table-search :deep([data-slot='field-switch-control']) {
    min-height: 34px;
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
  /* AI modified: when an uncollapsed search form has up to 4 fields, place actions inline on the same row instead of dropping to an empty second line. */
  .table-search:not(.table-search-collapsed)
    :deep([data-slot='field-group']:not(:has([data-slot='field']:nth-of-type(5)))) {
    grid-template-columns: repeat(4, minmax(0, 1fr)) auto;
  }
  /* AI modified: give keyword + switch forms room so the keyword placeholder never clips while the switch stays compact. */
  .table-search :deep([data-slot='field-group']:not(:has([data-slot='field']:nth-of-type(3)))) {
    grid-template-columns: minmax(280px, 340px) auto 1fr auto;
  }
}
</style>
