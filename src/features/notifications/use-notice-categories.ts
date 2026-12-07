import { computed, type Ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { dictsQueryKeys, listDictOptions, type DictOption } from '@/api/dicts';
// AI modified: list filters and badges follow the current account’s category dictionary.
export function useNoticeCategories(authContextKey: Readonly<Ref<string>>) {
  const noticeTypeDictQuery = useQuery({
    queryKey: computed(() => [...dictsQueryKeys.options(authContextKey.value), 'notice_type']),
    queryFn: ({ signal }) => listDictOptions('notice_type', signal),
    enabled: computed(() => Boolean(authContextKey.value)),
    staleTime: 5 * 60_000,
  });

  const categoryOptions = computed(() =>
    (noticeTypeDictQuery.data.value ?? []).map((opt) => ({
      label: opt.label,
      value: opt.value,
    })),
  );

  const categoryMap = computed(() => {
    const map = new Map<string, DictOption>();
    for (const option of noticeTypeDictQuery.data.value ?? []) {
      map.set(option.value, option);
    }
    return map;
  });

  function getCategoryLabel(category: string): string {
    return categoryMap.value.get(category)?.label ?? category;
  }

  function getCategoryBadgeVariant(
    category: string,
  ): 'default' | 'secondary' | 'destructive' | 'outline' {
    const color = categoryMap.value.get(category)?.color;
    if (color === 'destructive') return 'destructive';
    if (color === 'secondary') return 'secondary';
    if (color === 'outline') return 'outline';
    return 'default';
  }

  function getCategoryBadgeClass(category: string): string {
    const color = categoryMap.value.get(category)?.color;
    if (color === 'success') {
      return 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300';
    }
    if (color === 'warning') {
      return 'border-amber-500/30 bg-amber-500/15 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300';
    }
    return '';
  }

  return { categoryOptions, getCategoryLabel, getCategoryBadgeVariant, getCategoryBadgeClass };
}
