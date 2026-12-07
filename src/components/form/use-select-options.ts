// AI modified: TanStack Query observer bridge for FormSelectField async list, paginated, remote-search and label-resolution options.
import { useTabActive } from '@/composables/use-tab-lifecycle';
import { computed, onBeforeUnmount, shallowRef, watch, type ComputedRef, type Ref } from 'vue';
import {
  InfiniteQueryObserver,
  QueryObserver,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/vue-query';
import type {
  SelectListOptionsSource,
  SelectOption,
  SelectOptionsListResult,
  SelectOptionsSource,
  SelectOptionValue,
  SelectPaginatedOptionsSource,
} from './types';

type AnySelectOptionsSource = SelectOptionsSource<
  SelectOptionValue,
  unknown,
  unknown,
  unknown,
  unknown
>;

interface NormalizedSelectOption {
  readonly key: string;
  readonly label: string;
  readonly value: SelectOptionValue;
  readonly disabled: boolean;
}

export function encodeSelectKey(value: SelectOptionValue): string {
  return typeof value === 'number' ? `n:${value}` : `s:${value}`;
}

function extractRawItems<Raw>(
  data: unknown,
  getOptions?: (input: unknown) => readonly Raw[],
): readonly Raw[] {
  if (data === undefined || data === null) return [];
  if (getOptions) return getOptions(data) ?? [];
  if (Array.isArray(data)) return data as readonly Raw[];
  if (
    typeof data === 'object' &&
    'records' in data &&
    Array.isArray((data as SelectOptionsListResult<Raw>).records)
  ) {
    return (data as SelectOptionsListResult<Raw>).records;
  }
  return [];
}

function normalizeRawItem(
  item: unknown,
  source?: AnySelectOptionsSource,
): NormalizedSelectOption | null {
  if (typeof item === 'string') {
    return { key: encodeSelectKey(item), label: item, value: item, disabled: false };
  }
  if (item && typeof item === 'object') {
    const rawValue = source?.getOptionValue
      ? source.getOptionValue(item)
      : (item as { value?: unknown }).value;
    if (typeof rawValue !== 'string' && typeof rawValue !== 'number') return null;
    const rawLabel = source?.getOptionLabel
      ? source.getOptionLabel(item)
      : String((item as { label?: unknown }).label ?? rawValue);
    const disabled = source?.isOptionDisabled
      ? Boolean(source.isOptionDisabled(item))
      : Boolean((item as { disabled?: unknown }).disabled);
    return {
      key: encodeSelectKey(rawValue),
      label: rawLabel,
      value: rawValue,
      disabled,
    };
  }
  return null;
}

interface UseSelectOptionsParams {
  staticOptions: ComputedRef<readonly SelectOption<SelectOptionValue>[] | undefined>;
  optionsSource: ComputedRef<AnySelectOptionsSource | undefined>;
  formValues: ComputedRef<Readonly<Record<string, unknown>>>;
  selectedRawValues: ComputedRef<readonly SelectOptionValue[]>;
  searchTerm: Ref<string>;
  isOpen: Ref<boolean>;
  isComposing: Ref<boolean>;
  disabled: ComputedRef<boolean>;
  readonly: ComputedRef<boolean>;
  fallbackErrorText: ComputedRef<string>;
}

export function useSelectOptions(params: UseSelectOptionsParams) {
  const isTabActive = useTabActive();
  let queryClient: QueryClient | null = null;
  if (params.optionsSource.value) {
    try {
      queryClient = useQueryClient();
    } catch {
      queryClient = null;
    }
  }

  const hasOpened = shallowRef(false);
  const debouncedKeyword = shallowRef('');
  const asyncOptions = shallowRef<readonly NormalizedSelectOption[]>([]);
  const isLoading = shallowRef(false);
  const isError = shallowRef(false);
  const errorMessage = shallowRef('');
  const hasNextPage = shallowRef(false);
  const isFetchingNextPage = shallowRef(false);
  const resolvedLabelCache = shallowRef<Readonly<Record<string, string>>>({});

  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let listObserver: QueryObserver<unknown, Error> | null = null;
  let listUnsubscribe: (() => void) | null = null;
  let infiniteObserver: InfiniteQueryObserver<unknown, Error> | null = null;
  let infiniteUnsubscribe: (() => void) | null = null;
  let resolveObserver: QueryObserver<unknown, Error> | null = null;
  let resolveUnsubscribe: (() => void) | null = null;

  function clearDebounce() {
    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer);
      debounceTimer = undefined;
    }
  }

  function recordLabels(items: readonly NormalizedSelectOption[]) {
    if (!items.length) return;
    let changed = false;
    const next = { ...resolvedLabelCache.value };
    for (const item of items) {
      if (next[item.key] !== item.label) {
        next[item.key] = item.label;
        changed = true;
      }
    }
    if (changed) resolvedLabelCache.value = next;
  }

  watch(params.isOpen, (open) => {
    if (open) {
      hasOpened.value = true;
    } else {
      clearDebounce();
      if (debouncedKeyword.value !== '') debouncedKeyword.value = '';
    }
  });

  watch([params.searchTerm, params.isComposing], ([term, composing]) => {
    const source = params.optionsSource.value;
    if (!source?.remoteSearch) return;
    clearDebounce();
    if (composing) return;
    const trimmed = term.trim();
    const delay = source.searchDebounceMs ?? 300;
    if (delay <= 0) {
      debouncedKeyword.value = trimmed;
      return;
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = undefined;
      debouncedKeyword.value = trimmed;
    }, delay);
  });

  const isSourceEligible = computed(() => {
    const source = params.optionsSource.value;
    if (!source) return false;
    if (params.disabled.value || params.readonly.value) return false;
    if (source.enabled && !source.enabled(params.formValues.value)) return false;
    return true;
  });

  const shouldFetchCandidates = computed(() => {
    const source = params.optionsSource.value;
    if (!isTabActive.value || !source || !isSourceEligible.value) return false;
    return Boolean(source.preload) || hasOpened.value;
  });

  function teardownCandidateObservers() {
    listUnsubscribe?.();
    listUnsubscribe = null;
    listObserver = null;
    infiniteUnsubscribe?.();
    infiniteUnsubscribe = null;
    infiniteObserver = null;
  }

  function teardownResolveObserver() {
    resolveUnsubscribe?.();
    resolveUnsubscribe = null;
    resolveObserver = null;
  }

  let isCandidateQueryEnabled = false;

  function applyListResult(
    source: AnySelectOptionsSource,
    result: {
      data?: unknown;
      isPending: boolean;
      isFetching: boolean;
      isError: boolean;
      error: Error | null;
    },
  ) {
    // AI modified: disabled TanStack Query v5 observers report isPending=true with isFetching=false.
    isLoading.value =
      isCandidateQueryEnabled &&
      result.isFetching &&
      (result.isPending || asyncOptions.value.length === 0);
    const hasError = isCandidateQueryEnabled && result.isError;
    isError.value = hasError;
    errorMessage.value = hasError ? result.error?.message || params.fallbackErrorText.value : '';
    if (hasError) {
      asyncOptions.value = [];
      return;
    }
    const rawItems = extractRawItems(result.data, source.getOptions);
    const normalized = rawItems
      .map((item) => normalizeRawItem(item, source))
      .filter((item): item is NormalizedSelectOption => item !== null);
    asyncOptions.value = normalized;
    recordLabels(normalized);
  }

  function applyInfiniteResult(
    source: AnySelectOptionsSource,
    result: {
      data?: InfiniteData<unknown>;
      isPending: boolean;
      isFetching: boolean;
      isFetchingNextPage: boolean;
      hasNextPage: boolean;
      isError: boolean;
      error: Error | null;
    },
  ) {
    // AI modified: disabled TanStack Query v5 observers report isPending=true with isFetching=false.
    isLoading.value =
      isCandidateQueryEnabled &&
      result.isFetching &&
      !result.isFetchingNextPage &&
      (result.isPending || asyncOptions.value.length === 0);
    isFetchingNextPage.value = isCandidateQueryEnabled && result.isFetchingNextPage;
    hasNextPage.value = isCandidateQueryEnabled && Boolean(result.hasNextPage);
    const hasError = isCandidateQueryEnabled && result.isError;
    isError.value = hasError;
    errorMessage.value = hasError ? result.error?.message || params.fallbackErrorText.value : '';

    const pages = result.data?.pages ?? [];
    if (!pages.length) {
      asyncOptions.value = [];
      return;
    }
    const seen = new Set<string>();
    const combined: NormalizedSelectOption[] = [];
    for (const page of pages) {
      const rawItems = extractRawItems(page, source.getOptions);
      for (const item of rawItems) {
        const normalized = normalizeRawItem(item, source);
        if (normalized && !seen.has(normalized.key)) {
          seen.add(normalized.key);
          combined.push(normalized);
        }
      }
    }
    // Retain already-loaded pages when an append (fetchNextPage) fails.
    asyncOptions.value = combined;
    recordLabels(combined);
  }

  watch(
    () => {
      const source = params.optionsSource.value;
      if (!source || !queryClient) return null;
      const keyword = source.remoteSearch ? debouncedKeyword.value : '';
      const values = params.formValues.value;
      const enabled = shouldFetchCandidates.value;
      const config = source.query({ keyword, values });
      return { source, config, enabled };
    },
    (state) => {
      if (!state || !queryClient) {
        teardownCandidateObservers();
        asyncOptions.value = [];
        isLoading.value = false;
        isError.value = false;
        errorMessage.value = '';
        hasNextPage.value = false;
        isFetchingNextPage.value = false;
        return;
      }

      const { source, config, enabled } = state;
      const queryEnabled = enabled && (config.enabled ?? true);
      isCandidateQueryEnabled = queryEnabled;

      if (!queryEnabled) {
        isLoading.value = false;
        isError.value = false;
        errorMessage.value = '';
        hasNextPage.value = false;
        isFetchingNextPage.value = false;
        if (!isSourceEligible.value) {
          asyncOptions.value = [];
        }
      }

      if (source.mode === 'paginated') {
        if (listObserver) {
          listUnsubscribe?.();
          listUnsubscribe = null;
          listObserver = null;
        }
        const paginatedConfig = config as ReturnType<
          SelectPaginatedOptionsSource<
            SelectOptionValue,
            unknown,
            unknown,
            unknown,
            unknown
          >['query']
        >;
        const observerOptions = {
          queryKey: paginatedConfig.queryKey,
          initialPageParam: paginatedConfig.initialPageParam,
          queryFn: ({ pageParam, signal }: { pageParam: unknown; signal: AbortSignal }) =>
            paginatedConfig.queryFn({ pageParam, signal }),
          getNextPageParam: (lastPage: unknown, allPages: unknown[]) =>
            paginatedConfig.getNextPageParam(lastPage, allPages),
          enabled: queryEnabled,
          staleTime: paginatedConfig.staleTime,
          gcTime: paginatedConfig.gcTime,
          retry: false,
        };
        if (!infiniteObserver) {
          infiniteObserver = new InfiniteQueryObserver<unknown, Error>(
            queryClient,
            observerOptions,
          );
          infiniteUnsubscribe = infiniteObserver.subscribe((result) =>
            applyInfiniteResult(source, result),
          );
          applyInfiniteResult(source, infiniteObserver.getCurrentResult());
        } else {
          void infiniteObserver.setOptions(observerOptions);
          applyInfiniteResult(source, infiniteObserver.getCurrentResult());
        }
      } else {
        if (infiniteObserver) {
          infiniteUnsubscribe?.();
          infiniteUnsubscribe = null;
          infiniteObserver = null;
        }
        const listConfig = config as ReturnType<
          SelectListOptionsSource<SelectOptionValue, unknown, unknown>['query']
        >;
        const observerOptions = {
          queryKey: listConfig.queryKey,
          queryFn: ({ signal }: { signal: AbortSignal }) => listConfig.queryFn({ signal }),
          enabled: queryEnabled,
          staleTime: listConfig.staleTime,
          gcTime: listConfig.gcTime,
          retry: false,
        };
        if (!listObserver) {
          listObserver = new QueryObserver<unknown, Error>(queryClient, observerOptions);
          listUnsubscribe = listObserver.subscribe((result) => applyListResult(source, result));
          applyListResult(source, listObserver.getCurrentResult());
        } else {
          void listObserver.setOptions(observerOptions);
          applyListResult(source, listObserver.getCurrentResult());
        }
      }
    },
    { immediate: true, deep: true },
  );

  // Label resolution for selected IDs missing from selectedLabels and loaded options cache.
  watch(
    () => {
      const source = params.optionsSource.value;
      if (!source?.resolveSelected || !queryClient) return null;
      const missingIds = params.selectedRawValues.value.filter((value) => {
        if (source.selectedLabels && value in source.selectedLabels) return false;
        const key = encodeSelectKey(value);
        if (key in resolvedLabelCache.value) return false;
        return true;
      });
      if (!missingIds.length) return null;
      const config = source.resolveSelected(missingIds, params.formValues.value);
      return config ? { source, config, enabled: isTabActive.value } : null;
    },
    (state) => {
      if (!state || !queryClient) {
        teardownResolveObserver();
        return;
      }
      const { source, config, enabled } = state;
      const observerOptions = {
        enabled,
        queryKey: config.queryKey,
        queryFn: ({ signal }: { signal: AbortSignal }) => config.queryFn({ signal }),
        staleTime: config.staleTime,
        gcTime: config.gcTime,
        retry: false,
      };
      const applyResolved = (data: unknown) => {
        const items = extractRawItems(data)
          .map((item) => normalizeRawItem(item, source))
          .filter((item): item is NormalizedSelectOption => item !== null);
        recordLabels(items);
      };
      if (!resolveObserver) {
        resolveObserver = new QueryObserver<unknown, Error>(queryClient, observerOptions);
        resolveUnsubscribe = resolveObserver.subscribe((result) => {
          if (result.data) applyResolved(result.data);
        });
        const current = resolveObserver.getCurrentResult();
        if (current.data) applyResolved(current.data);
      } else {
        void resolveObserver.setOptions(observerOptions);
        const current = resolveObserver.getCurrentResult();
        if (current.data) applyResolved(current.data);
      }
    },
    { immediate: true, deep: true },
  );

  const normalizedOptions = computed<readonly NormalizedSelectOption[]>(() => {
    if (params.optionsSource.value) return asyncOptions.value;
    return (params.staticOptions.value ?? [])
      .map((option) => normalizeRawItem(option))
      .filter((item): item is NormalizedSelectOption => item !== null);
  });

  function resolveLabel(key: string): string {
    const source = params.optionsSource.value;
    const rawText = key.startsWith('n:') || key.startsWith('s:') ? key.slice(2) : key;
    if (source?.selectedLabels) {
      const numericCandidate = key.startsWith('n:') ? Number(rawText) : rawText;
      if (numericCandidate in source.selectedLabels) {
        return source.selectedLabels[numericCandidate]!;
      }
      if (rawText in source.selectedLabels) {
        return source.selectedLabels[rawText]!;
      }
    }
    const fromCurrent = normalizedOptions.value.find((item) => item.key === key);
    if (fromCurrent) return fromCurrent.label;
    if (key in resolvedLabelCache.value) return resolvedLabelCache.value[key]!;
    return rawText;
  }

  async function retry() {
    if (isLoading.value || isFetchingNextPage.value) return;
    if (infiniteObserver) {
      const current = infiniteObserver.getCurrentResult();
      if (current.isFetching) return;
      // AI modified: an append failure leaves earlier pages cached; retry the missing page.
      if (current.isFetchNextPageError) await infiniteObserver.fetchNextPage();
      else await infiniteObserver.refetch();
      return;
    }
    if (listObserver) {
      if (listObserver.getCurrentResult().isFetching) return;
      await listObserver.refetch();
    }
  }

  async function loadMore() {
    if (!infiniteObserver || isFetchingNextPage.value || !hasNextPage.value) return;
    await infiniteObserver.fetchNextPage();
  }

  onBeforeUnmount(() => {
    clearDebounce();
    teardownCandidateObservers();
    teardownResolveObserver();
  });

  return {
    normalizedOptions,
    isLoading,
    isError,
    errorMessage,
    hasNextPage,
    isFetchingNextPage,
    isRemoteSearch: computed(() => Boolean(params.optionsSource.value?.remoteSearch)),
    resolveLabel,
    retry,
    loadMore,
  };
}
