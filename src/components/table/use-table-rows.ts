import { computed, shallowRef, watch, type Ref } from 'vue';
import { useAppI18n } from '@/locales';
import { inspectRows } from './table-structure';
import { readCellValue } from './table-cell';
import { reorderIds, type DropSide } from './use-drag-reorder';
import type { DataTableProps, DataTableColumn, TableRequest } from './types';
import {
  useTable,
  tableFeatures,
  rowPaginationFeature,
  rowSortingFeature,
  rowSelectionFeature,
  type RowSelectionState,
} from '@tanstack/vue-table';

// AI modified: selection, expansion and row order operate on the same validated records.
export function useTableRows<T extends object, S extends object, C>(
  props: DataTableProps<T, S, C>,
  source: {
    records: Readonly<Ref<readonly T[]>>;
    total: Readonly<Ref<number>>;
    request: Readonly<Ref<TableRequest<S, C>>>;
    leafColumns: Readonly<Ref<readonly DataTableColumn<T>[]>>;
    columnError: () => string;
    hasDetails: () => boolean;
    isFetching: () => boolean;
    hasData: () => boolean;
    queryKey: () => string;
    hasAppliedSearch: () => boolean;
    onMove: (fromId: string, toId: string, orderedIds: readonly string[]) => void;
  },
) {
  const { records, total, request, leafColumns } = source;
  const { t } = useAppI18n();
  const selection = shallowRef<RowSelectionState>({});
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
  const customRowOrder = shallowRef<readonly string[]>([]);
  function resetRowOrder() {
    customRowOrder.value = [];
  }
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
  const contractError = computed(() => source.columnError() || structure.value.error);
  const safeRecords = computed(() =>
    contractError.value ? [] : structure.value.rows.map((row) => row.record),
  );
  const hasSelectableRows = computed(() =>
    safeRecords.value.some((row) => props.isRowSelectable?.(row) ?? true),
  );
  const expandedIds = shallowRef<ReadonlySet<string>>(new Set());
  const orderedRows = computed(() => {
    const base = structure.value.rows;
    if (!props.rowDraggable || props.getChildren || !customRowOrder.value.length) return base;
    const rank = new Map(customRowOrder.value.map((id, index) => [id, index]));
    return [...base].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
  });
  const orderedRecords = computed(() => orderedRows.value.map((row) => row.record));
  const visibleRows = computed(() =>
    orderedRows.value.filter((row) => row.ancestors.every((id) => expandedIds.value.has(id))),
  );
  function moveRow(fromId: string, toId: string, side?: DropSide) {
    if (!props.rowDraggable || props.getChildren) return;
    const ids = visibleRows.value.map((row) => row.id);
    const next = reorderIds(ids, fromId, toId, side);
    if (!next) return;
    customRowOrder.value = next;
    source.onMove(fromId, toId, next);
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
        .filter((row) => row.hasChildren || source.hasDetails())
        .map((row) => row.id),
    );
  }
  function collapseAll() {
    expandedIds.value = new Set();
  }
  const selectedRows = computed(() =>
    orderedRecords.value.filter(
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
      !source.isFetching() &&
      structure.value.rows.some(
        (row) => (row.hasChildren || source.hasDetails()) && !expandedIds.value.has(row.id),
      ),
  );
  const canCollapseAll = computed(() => !source.isFetching() && expandedIds.value.size > 0);
  const columns = computed(() =>
    leafColumns.value.map((column) => ({
      id: column.id,
      header: column.title,
      accessorFn: (row: T) => readCellValue(column, row),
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
    enableRowSelection: (row) =>
      Boolean(props.selectable) && (props.isRowSelectable?.(row.original) ?? true),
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
  function clearSelection(ids?: readonly (string | number)[]) {
    if (!ids) {
      selection.value = {};
      return;
    }
    const remaining = { ...selection.value };
    for (const id of ids) delete remaining[String(id)];
    selection.value = remaining;
  }
  // AI modified: new searches reveal matching ancestor paths; refresh only retains still-valid expansion IDs.
  let expandedQueryKey = '';
  watch(records, () => {
    const ids = new Set(structure.value.rows.map((row) => row.id));
    expandedIds.value = new Set([...expandedIds.value].filter((id) => ids.has(id)));
    if (source.hasData()) {
      const queryKey = source.queryKey();
      if (queryKey !== expandedQueryKey && props.getChildren && source.hasAppliedSearch())
        expandAll();
      expandedQueryKey = queryKey;
    }
  });
  function retainSelectedRows() {
    selection.value = Object.fromEntries(selectedIds.value.map((id) => [String(id), true]));
  }
  return {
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
  };
}
