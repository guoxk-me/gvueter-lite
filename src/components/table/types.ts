import type { FormField } from '@/components/form/types';
import type { QueryFunction, QueryKey } from '@tanstack/vue-query';
import type { VNodeChild } from 'vue';
export interface PageResult<T> {
  records: T[];
  total: number;
}
export interface TableSort {
  field: string;
  direction: 'asc' | 'desc';
}
export interface TableRequest<S, C> {
  search: S;
  context: C;
  page: number;
  pageSize: number;
  sort: TableSort | null;
}
export interface TableQuery<T> {
  queryKey: QueryKey;
  queryFn: QueryFunction<PageResult<T>>;
  enabled?: boolean;
  staleTime?: number;
  gcTime?: number;
}
export interface DataTableColumn<T> {
  id: string;
  title: string;
  field?: keyof T & string;
  read?: (row: T) => unknown;
  render?: (context: { row: T; value: unknown }) => VNodeChild;
  exportValue?: (row: T) => string | number | boolean | null;
  exportable?: boolean;
  sortField?: keyof T & string;
  wrap?: boolean;
  hideable?: boolean;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  align?: 'left' | 'center' | 'right';
  emptyText?: string;
  tooltip?: string;
}
export type TableDensity = 'compact' | 'default' | 'comfortable';

export interface TableSyncState<S extends object = Record<string, never>> {
  search?: Partial<S>;
  page?: number;
  pageSize?: number;
  sort?: TableSort | null;
}

export interface TableUrlSyncAdapter<S extends object = Record<string, never>> {
  readonly ready: { readonly value: boolean };
  readonly initialState: TableSyncState<S>;
  readonly externalVersion: { readonly value: number };
  readonly externalState: { readonly value: TableSyncState<S> | null };
  readonly syncedSearchKeys: readonly string[];
  write: (state: Required<TableSyncState<S>>) => void;
}

export interface TableRowAction {
  id: string;
  label: string;
  visible?: boolean;
  disabled?: boolean;
  variant?: 'default' | 'destructive';
  confirm?: {
    title: string;
    description?: string;
    confirmLabel?: string;
  };
  onClick: () => void | Promise<void>;
}

export type TableCommandOutcome = {
  status: 'success' | 'failed' | 'validation-failed' | 'not-executed' | 'superseded';
};

export interface DataTableHandle<T> {
  refresh: () => Promise<TableCommandOutcome>;
  submitSearch: () => Promise<TableCommandOutcome>;
  resetSearch: () => Promise<TableCommandOutcome>;
  resetLayout: () => void;
  setDensity: (density: TableDensity) => void;
  toggleFullscreen: () => void;
  clearSelection: (ids?: readonly (string | number)[]) => void;
  readonly density: TableDensity;
  readonly isFullscreen: boolean;
  readonly selectedIds: readonly (string | number)[];
  readonly selectedRows: readonly T[];
  readonly isLoading: boolean;
  readonly isFetching: boolean;
  readonly error: Error | null;
}

// AI modified: the resource owns the atomic write and cache invalidation, while the table owns confirmation and selection.
export interface TableBatchAction<T> {
  id: string;
  label: string;
  variant?: 'default' | 'destructive';
  eligible?: (row: T) => boolean;
  execute: (ids: readonly (string | number)[]) => Promise<void>;
}

// AI modified: the component and its row model use one table contract.
export interface DataTableProps<T extends object, S extends object, C> {
  tableId: string;
  errorRole?: 'alert' | 'status';
  legacyTableIds?: readonly string[];
  label?: string;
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
  getRowLabel?: (row: T) => string;
  paginated?: boolean;
  fillHeight?: boolean;
  scrollHeight?: number;
  stickyHeader?: boolean;
  pageSize?: number;
  pageSizeOptions?: readonly number[];
}
