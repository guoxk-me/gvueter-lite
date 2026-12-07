import { computed, nextTick, shallowRef, type Ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { readField, writeField } from '@/components/form/field-path';
import { copySnapshot } from '@/composables/state-snapshot';
import type { TableQuery, TableRequest, TableCommandOutcome, TableUrlSyncAdapter } from './types';
import type { QueryRuntime } from '@/query/runtime';
interface TableRequestSource<T, S extends object, C> {
  query: (request: TableRequest<S, C>) => TableQuery<T>;
  urlSync?: TableUrlSyncAdapter<S>;
  searchDefaults?: S;
  queryContext?: C;
  pageSize: number;
  queryEnabled: boolean;
}
// AI modified: URL state, observer identity and command completion follow the same request.
export function useTableRequest<T extends object, S extends object, C>(
  props: TableRequestSource<T, S, C>,
  runtime: QueryRuntime,
  isVisible: Readonly<Ref<boolean>>,
  isAlive: () => boolean,
  currentCommand: () => number,
) {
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
  const options = computed(() => props.query(copySnapshot(request.value)));
  const canRead = computed(
    () =>
      Boolean(runtime.identity.value) &&
      props.queryEnabled &&
      (!props.urlSync || props.urlSync.ready.value) &&
      options.value.enabled !== false,
  );
  const enabled = computed(() => canRead.value && isVisible.value);
  const resource = useQuery(
    computed(() => ({ ...options.value, enabled: enabled.value, placeholderData: undefined })),
    runtime.client,
  );
  const records = computed(() => (canRead.value ? (resource.data.value?.records ?? []) : []));
  const total = computed(() => (canRead.value ? (resource.data.value?.total ?? 0) : 0));
  function updateRequest(patch: Partial<TableRequest<S, C>>, syncUrl: boolean) {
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
  async function waitForQuery(run: number, force = false): Promise<TableCommandOutcome> {
    await nextTick();
    if (!isAlive() || !enabled.value) return { status: 'not-executed' };
    if (run !== currentCommand()) return { status: 'superseded' };
    // AI modified: join the observer's new-key request instead of issuing a second fast request.
    if (force) await resource.refetch({ cancelRefetch: false });
    else if (resource.isFetching.value) {
      try {
        await runtime.client.fetchQuery(options.value);
      } catch {
        /* QueryCache owns final feedback. */
      }
    }
    if (!isAlive() || !enabled.value) return { status: 'not-executed' };
    if (run !== currentCommand()) return { status: 'superseded' };
    return { status: resource.isError.value ? 'failed' : 'success' };
  }
  return {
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
  };
}
