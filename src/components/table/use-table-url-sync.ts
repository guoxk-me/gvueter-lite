import { onActivated, onBeforeUnmount, onDeactivated, shallowRef, watch } from 'vue';
import { useRoute, useRouter, type LocationQuery, type LocationQueryValue } from 'vue-router';
import { parseDate } from '@internationalized/date';
import { copySnapshot, snapshotKey } from '@/composables/state-snapshot';
import { readField, writeField } from '@/components/form/field-path';
import type { NumberRangeValue } from '@/components/form';
import type { TableSort, TableSyncState, TableUrlSyncAdapter } from './types';

export interface TableUrlFieldCodec<V = unknown> {
  /** Query parameter name in URL; defaults to the search field path. */
  param?: string;
  parse: (raw: string) => V | undefined;
  serialize?: (value: V) => string | undefined;
}

export type TableUrlFieldMap<S extends object> = {
  readonly [K in keyof S & string]?: TableUrlFieldCodec<S[K]>;
};

export interface UseTableUrlSyncOptions<S extends object> {
  /** Default search values used to omit default parameters and fall back on invalid URL values. */
  searchDefaults: S;
  /** Explicit allowlist of search fields permitted to sync with URL query parameters. */
  fields: TableUrlFieldMap<S>;
  /** Allowed page sizes; defaults to [10, 20, 50, 100]. */
  pageSizeOptions?: readonly number[];
  /** Default page size; defaults to 20. */
  defaultPageSize?: number;
  /** Allowed sort fields; omit or pass empty array to disable sort URL sync. */
  sortableFields?: readonly string[];
  /** Sync pagination params (`page` and `pageSize`); defaults to true. */
  syncPagination?: boolean;
  /** Optional prefix for query parameter names when multiple tables share one page. */
  prefix?: string;
  /** History update strategy; defaults to 'replace' so filtering/paging does not pollute history. */
  history?: 'replace' | 'push';
}

export const urlStringCodec: TableUrlFieldCodec<string> = {
  parse: (raw) => raw,
  serialize: (value) => value,
};

export const urlBooleanCodec: TableUrlFieldCodec<boolean> = {
  parse: (raw) => {
    if (raw === '1' || raw === 'true') return true;
    if (raw === '0' || raw === 'false') return false;
    return undefined;
  },
  serialize: (value) => (value ? '1' : '0'),
};

export function urlEnumCodec<T extends string>(allowed: readonly T[]): TableUrlFieldCodec<string> {
  const valid = new Set<string>(allowed);
  return {
    parse: (raw) => (raw === '' || valid.has(raw) ? raw : undefined),
    serialize: (value) => value,
  };
}

export function urlStringArrayCodec<T extends string = string>(
  allowed?: readonly T[],
  delimiter = ',',
): TableUrlFieldCodec<readonly string[]> {
  const valid = allowed ? new Set<string>(allowed) : null;
  return {
    parse: (raw) => {
      if (raw === '') return [];
      const items = raw
        .split(delimiter)
        .map((item) => item.trim())
        .filter(Boolean);
      const unique = [...new Set(valid ? items.filter((item) => valid.has(item)) : items)];
      if (allowed) {
        return allowed.filter((item) => unique.includes(item));
      }
      return unique;
    },
    serialize: (value) => value.join(delimiter),
  };
}

export function urlDelimitedEnumCodec<T extends string>(
  allowed: readonly T[],
  valueSeparator = '、',
  urlSeparator = ',',
): TableUrlFieldCodec<string> {
  const arrayCodec = urlStringArrayCodec(allowed, urlSeparator);
  return {
    parse: (raw) => {
      if (raw === '') return '';
      const parsed = arrayCodec.parse(raw);
      return parsed && parsed.length ? parsed.join(valueSeparator) : undefined;
    },
    serialize: (value) => {
      if (!value) return '';
      return value
        .split(valueSeparator)
        .map((item) => item.trim())
        .filter(Boolean)
        .join(urlSeparator);
    },
  };
}

function isIsoCalendarDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  try {
    return parseDate(text).toString() === text;
  } catch {
    return false;
  }
}

export const urlDateCodec: TableUrlFieldCodec<string> = {
  parse: (raw) => {
    if (raw === '') return '';
    return isIsoCalendarDate(raw) ? raw : undefined;
  },
  serialize: (value) => value,
};

export const urlDateRangeCodec: TableUrlFieldCodec<string> = {
  parse: (raw) => {
    if (raw === '') return '';
    const parts = raw.split('~');
    if (parts.length !== 2) return undefined;
    const [start, end] = parts;
    if (!start || !end || !isIsoCalendarDate(start) || !isIsoCalendarDate(end) || start > end)
      return undefined;
    return `${start} 至 ${end}`;
  },
  serialize: (value) => {
    if (!value) return '';
    const [start, end] = value.split(' 至 ');
    return start && end ? `${start}~${end}` : '';
  },
};

function parseFiniteNumber(raw: string): number | null | undefined {
  if (raw === '') return null;
  if (!/^-?\d+(?:\.\d+)?$/.test(raw)) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export const urlNumberRangeCodec: TableUrlFieldCodec<NumberRangeValue> = {
  parse: (raw) => {
    if (raw === '') return { min: null, max: null };
    const parts = raw.split('~');
    if (parts.length !== 2) return undefined;
    const min = parseFiniteNumber(parts[0]!);
    const max = parseFiniteNumber(parts[1]!);
    if (min === undefined || max === undefined) return undefined;
    if (min !== null && max !== null && min > max) return undefined;
    return { min, max };
  },
  serialize: (value) => {
    if (value.min === null && value.max === null) return '';
    return `${value.min ?? ''}~${value.max ?? ''}`;
  },
};

function firstQueryValue(
  value: LocationQueryValue | LocationQueryValue[] | undefined,
): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const first = value.find((item): item is string => typeof item === 'string');
    return first ?? null;
  }
  return null;
}

// AI modified: keep route reading/writing outside DataTable core and bound to the owning KeepAlive tab identity.
export function useTableUrlSync<S extends object>(
  options: UseTableUrlSyncOptions<S>,
): TableUrlSyncAdapter<S> {
  const route = useRoute();
  const router = useRouter();
  const prefix = options.prefix ?? '';
  const syncPagination = options.syncPagination ?? true;
  const pageSizeOptions = options.pageSizeOptions ?? [10, 20, 50, 100];
  const defaultPageSize = options.defaultPageSize ?? 20;
  const sortableFields = new Set(options.sortableFields ?? []);
  const historyMode = options.history ?? 'replace';

  const pageKey = `${prefix}page`;
  const pageSizeKey = `${prefix}pageSize`;
  const sortKey = `${prefix}sort`;
  const fieldEntries = Object.entries(options.fields)
    .filter((entry): entry is [string, TableUrlFieldCodec<unknown>] => Boolean(entry[1]))
    .map(([fieldName, codec]) => ({
      fieldName,
      paramName: `${prefix}${codec.param ?? fieldName}`,
      codec,
    }));
  const managedParams = new Set<string>([
    ...fieldEntries.map((entry) => entry.paramName),
    ...(syncPagination ? [pageKey, pageSizeKey] : []),
    ...(sortableFields.size ? [sortKey] : []),
  ]);

  const ownerName = route.name;
  const ownerParamsKey = snapshotKey(route.params);
  let active = true;
  let alive = true;
  let lastAppliedKey = '';
  let writeGeneration = 0;
  let pendingWriteToken = 0;
  let inFlightWrites = 0;

  function isOwnerRouteActive() {
    return (
      alive && active && route.name === ownerName && snapshotKey(route.params) === ownerParamsKey
    );
  }

  function parseFromQuery(query: LocationQuery): TableSyncState<S> {
    const search = copySnapshot(options.searchDefaults);
    for (const { fieldName, paramName, codec } of fieldEntries) {
      const raw = firstQueryValue(query[paramName]);
      if (raw === null) continue;
      const parsed = codec.parse(raw);
      if (parsed !== undefined) writeField(search, fieldName, parsed);
    }

    const state: TableSyncState<S> = { search };

    if (syncPagination) {
      let page = 1;
      let pageSize = defaultPageSize;
      const rawPage = firstQueryValue(query[pageKey]);
      if (rawPage !== null && /^\d+$/.test(rawPage)) {
        const parsedPage = Number.parseInt(rawPage, 10);
        if (Number.isSafeInteger(parsedPage) && parsedPage >= 1) page = parsedPage;
      }
      const rawSize = firstQueryValue(query[pageSizeKey]);
      if (rawSize !== null && /^\d+$/.test(rawSize)) {
        const parsedSize = Number.parseInt(rawSize, 10);
        if (pageSizeOptions.includes(parsedSize)) pageSize = parsedSize;
      }
      state.page = page;
      state.pageSize = pageSize;
    }

    if (sortableFields.size) {
      let sort: TableSort | null = null;
      const rawSort = firstQueryValue(query[sortKey]);
      if (rawSort) {
        const sep = rawSort.lastIndexOf(':');
        if (sep > 0) {
          const field = rawSort.slice(0, sep);
          const direction = rawSort.slice(sep + 1);
          if (sortableFields.has(field) && (direction === 'asc' || direction === 'desc')) {
            sort = { field, direction };
          }
        }
      }
      state.sort = sort;
    }

    return state;
  }

  function serializeManaged(state: TableSyncState<S>): Record<string, string> {
    const next: Record<string, string> = {};
    if (state.search) {
      for (const { fieldName, paramName, codec } of fieldEntries) {
        const current = readField(state.search, fieldName);
        const fallback = readField(options.searchDefaults, fieldName);
        if (current === undefined || snapshotKey(current) === snapshotKey(fallback)) continue;
        const serialized = codec.serialize ? codec.serialize(current) : String(current);
        if (serialized !== undefined) next[paramName] = serialized;
      }
    }
    if (syncPagination) {
      if (state.page !== undefined && state.page > 1) next[pageKey] = String(state.page);
      if (state.pageSize !== undefined && state.pageSize !== defaultPageSize)
        next[pageSizeKey] = String(state.pageSize);
    }
    if (sortableFields.size && state.sort && sortableFields.has(state.sort.field)) {
      next[sortKey] = `${state.sort.field}:${state.sort.direction}`;
    }
    return next;
  }

  const initialParsed = parseFromQuery(route.query);
  lastAppliedKey = snapshotKey(initialParsed);

  const ready = shallowRef(true);
  const externalVersion = shallowRef(0);
  const externalState = shallowRef<TableSyncState<S> | null>(null);

  function syncFromExternalRoute() {
    if (!isOwnerRouteActive() || pendingWriteToken !== 0 || inFlightWrites > 0) return;
    const parsed = parseFromQuery(route.query);
    const key = snapshotKey(parsed);
    if (key === lastAppliedKey) return;
    lastAppliedKey = key;
    externalState.value = parsed;
    externalVersion.value += 1;
  }

  watch(
    () => route.fullPath,
    () => {
      syncFromExternalRoute();
    },
  );

  onActivated(() => {
    active = true;
    syncFromExternalRoute();
  });

  onDeactivated(() => {
    active = false;
    writeGeneration += 1;
    pendingWriteToken = 0;
  });

  onBeforeUnmount(() => {
    alive = false;
    active = false;
    writeGeneration += 1;
    pendingWriteToken = 0;
  });

  function write(state: Required<TableSyncState<S>>) {
    const normalized: TableSyncState<S> = {
      search: copySnapshot(options.searchDefaults),
    };
    if (syncPagination) {
      normalized.page = state.page;
      normalized.pageSize = state.pageSize;
    }
    if (sortableFields.size) {
      normalized.sort =
        state.sort && sortableFields.has(state.sort.field) ? copySnapshot(state.sort) : null;
    }
    for (const { fieldName } of fieldEntries) {
      const current = readField(state.search, fieldName);
      if (current !== undefined && normalized.search)
        writeField(normalized.search, fieldName, current);
    }
    lastAppliedKey = snapshotKey(normalized);
    if (!isOwnerRouteActive()) return;

    const desiredManaged = serializeManaged(normalized);
    const currentManaged: Record<string, string> = {};
    for (const param of managedParams) {
      const value = firstQueryValue(route.query[param]);
      if (value !== null) currentManaged[param] = value;
    }
    if (snapshotKey(desiredManaged) === snapshotKey(currentManaged) && inFlightWrites === 0) return;

    const nextQuery: LocationQuery = {};
    for (const [key, value] of Object.entries(route.query)) {
      if (!managedParams.has(key)) nextQuery[key] = value;
    }
    for (const [key, value] of Object.entries(desiredManaged)) {
      nextQuery[key] = value;
    }

    const token = ++writeGeneration;
    pendingWriteToken = token;
    queueMicrotask(() => {
      if (token !== writeGeneration || !isOwnerRouteActive()) {
        if (pendingWriteToken === token) pendingWriteToken = 0;
        return;
      }
      const navigate = historyMode === 'push' ? router.push : router.replace;
      inFlightWrites += 1;
      void navigate({ query: nextQuery })
        .catch(() => {
          /* Navigation aborts or redundant transitions do not disrupt local table state. */
        })
        .finally(() => {
          inFlightWrites = Math.max(0, inFlightWrites - 1);
          if (pendingWriteToken === token) {
            pendingWriteToken = 0;
            if (inFlightWrites === 0) syncFromExternalRoute();
          }
        });
    });
  }

  return {
    ready,
    initialState: initialParsed,
    externalVersion,
    externalState,
    syncedSearchKeys: fieldEntries.map((entry) => entry.fieldName),
    write,
  };
}
