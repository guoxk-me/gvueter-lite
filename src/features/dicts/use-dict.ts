import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQueryRuntime } from '@/query/runtime';
import { useQuery } from '@tanstack/vue-query';
import { dictsQueryKeys, listDictOptions, type DictOption } from '@/api/dicts';
// AI modified: filters, summaries and badges share one account-scoped dictionary.
export function useDict(code: MaybeRefOrGetter<string>) {
  const runtime = useQueryRuntime();
  const query = computed(() => {
    const context = runtime.identity.value?.context ?? '';
    const dictCode = toValue(code);
    return {
      queryKey: [...dictsQueryKeys.options(context), dictCode],
      queryFn: ({ signal }: { signal?: AbortSignal }) => listDictOptions(dictCode, signal),
      enabled: Boolean(context && dictCode),
      staleTime: 5 * 60_000,
    };
  });
  const dictionary = useQuery(query);
  const options = computed(() => dictionary.data.value ?? []);
  const labels = computed(() =>
    Object.fromEntries(options.value.map((option) => [option.value, option.label])),
  );
  const optionsSource = {
    query: () => query.value,
    get selectedLabels() {
      return labels.value;
    },
  };
  const byCode = computed(() => {
    const map = new Map<string, DictOption>();
    for (const option of dictionary.data.value ?? []) {
      map.set(option.value, option);
    }
    return map;
  });

  function label(value: string): string {
    return byCode.value.get(value)?.label ?? value;
  }

  function variant(value: string): 'default' | 'secondary' | 'destructive' | 'outline' {
    const color = byCode.value.get(value)?.color;
    if (color === 'destructive') return 'destructive';
    if (color === 'secondary') return 'secondary';
    if (color === 'outline') return 'outline';
    return 'default';
  }

  function badgeClass(value: string): string {
    const color = byCode.value.get(value)?.color;
    if (color === 'success') {
      return 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300';
    }
    if (color === 'warning') {
      return 'border-amber-500/30 bg-amber-500/15 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300';
    }
    return '';
  }

  return { optionsSource, options, label, variant, badgeClass };
}
