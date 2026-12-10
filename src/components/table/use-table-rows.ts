import { computed, shallowRef, type Ref } from 'vue';
import { useAppI18n } from '@/locales';
import { readCellValue } from './table-cell';
import type { DataTableProps, DataTableColumn, TableRequest } from './types';
import {
  useTable,
  tableFeatures,
  rowPaginationFeature,
  rowSortingFeature,
  rowSelectionFeature,
  type RowSelectionState,
} from '@tanstack/vue-table';

// AI modified: validate row identity before exposing records for selection.
export function useTableRows<T extends object, S extends object, C>(
  props: DataTableProps<T, S, C>,
  source: {
    records: Readonly<Ref<readonly T[]>>;
    total: Readonly<Ref<number>>;
    request: Readonly<Ref<TableRequest<S, C>>>;
    leafColumns: Readonly<Ref<readonly DataTableColumn<T>[]>>;
    columnError: () => string;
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
  const structure = computed(() => {
    try {
      const ids = new Set<string>();
      for (const record of records.value) {
        const id = String(rowId(record));
        if (ids.has(id)) throw new Error(t('table.errors.duplicateRowKey'));
        ids.add(id);
      }
      return { rows: records.value, error: '' };
    } catch (error) {
      return {
        rows: [],
        error: error instanceof Error ? error.message : t('table.errors.invalidRows'),
      };
    }
  });
  const contractError = computed(() => source.columnError() || structure.value.error);
  const safeRecords = computed(() => (contractError.value ? [] : [...structure.value.rows]));
  const hasSelectableRows = computed(() =>
    safeRecords.value.some((row) => props.isRowSelectable?.(row) ?? true),
  );
  const selectedRows = computed(() =>
    safeRecords.value.filter(
      (row) => selection.value[String(rowId(row))] && (props.isRowSelectable?.(row) ?? true),
    ),
  );
  const selectedIds = computed(() => selectedRows.value.map(rowId));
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
  function retainSelectedRows() {
    selection.value = Object.fromEntries(selectedIds.value.map((id) => [String(id), true]));
  }
  return {
    rowId,
    contractError,
    safeRecords,
    hasSelectableRows,
    selectedRows,
    selectedIds,
    table,
    clearSelection,
    retainSelectedRows,
  };
}
