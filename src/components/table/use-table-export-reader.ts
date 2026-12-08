import type { TableQuery, TableRequest } from './types';
import { inspectRows } from './table-structure';
import { copySnapshot } from '@/composables/state-snapshot';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';

// AI modified: export all pages against one request and identity, including subsequent retries.
export function useTableExportReader<T extends object, S extends object, C>(source: {
  scope: () => string;
  request: () => TableRequest<S, C>;
  total: () => number;
  canRead: () => boolean;
  query: (request: TableRequest<S, C>) => TableQuery<T>;
  rowId: (row: T) => string | number;
  children: () => ((row: T) => readonly T[] | undefined) | undefined;
}) {
  const runtime = useQueryRuntime();
  const { t } = useAppI18n();
  return async function readExportRows(
    signal: AbortSignal,
    onProgress?: (progress: {
      loaded: number;
      total: number;
      page: number;
      pageCount: number;
    }) => void,
  ): Promise<readonly T[]> {
    const scope = source.scope();
    const snapshot = copySnapshot(source.request());
    const expected = source.total();
    const totalPages = Math.max(1, Math.ceil(expected / snapshot.pageSize));
    const exported: T[] = [];
    const ids = new Set<string>();
    function checkScope() {
      signal.throwIfAborted();
      if (!source.canRead() || source.scope() !== scope)
        throw new Error(t('table.errors.queryChangedReexport'));
    }
    for (let page = 1; exported.length < expected; page++) {
      checkScope();
      onProgress?.({ loaded: exported.length, total: expected, page, pageCount: totalPages });
      const query = source.query({ ...snapshot, page });
      if (query.enabled === false) throw new Error(t('table.errors.queryUnavailable'));
      // AI modified: the export owns this read, so cancelling it never cancels a visible page's query.
      const response = await query.queryFn({
        queryKey: query.queryKey,
        client: runtime.client,
        signal,
        meta: undefined,
      });
      checkScope();
      if (
        response.total !== expected ||
        response.records.length !== Math.min(snapshot.pageSize, expected - exported.length)
      )
        throw new Error(t('table.errors.listChangedReexport'));
      for (const row of response.records) {
        const id = String(source.rowId(row));
        if (ids.has(id)) throw new Error(t('table.errors.listChangedReexport'));
        ids.add(id);
        exported.push(row);
      }
      onProgress?.({ loaded: exported.length, total: expected, page, pageCount: totalPages });
    }
    const children = source.children();
    return children
      ? inspectRows(exported, source.rowId, children).map((row) => row.record)
      : exported;
  };
}
