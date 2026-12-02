import { computed, watch, type Ref } from 'vue';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { useEventListener } from '@vueuse/core';
import { settingsQueryKeys, getPublicSettings } from '@/api/settings';
import { applySiteBrand, siteSettingsEventKey } from '@/config/brand';

export function useSiteBrand(enabled: boolean, context: Readonly<Ref<string>>) {
  const client = useQueryClient();
  const queryKey = computed(() => settingsQueryKeys.publicSite(context.value));
  // AI modified: startup, session recovery and the upload dialog share the authoritative public policy.
  const policy = useQuery({
    queryKey,
    queryFn: ({ signal }) => getPublicSettings(signal),
    enabled,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
  });
  watch(
    policy.data,
    (site) => {
      if (site) applySiteBrand(site);
    },
    { immediate: true },
  );
  useEventListener(window, 'focus', () => {
    if (enabled && document.visibilityState === 'visible')
      void policy.refetch({ cancelRefetch: false });
  });
  useEventListener(window, 'storage', async (event) => {
    if (!enabled || event.key !== siteSettingsEventKey) return;
    // A notification can arrive while the first read is still returning the previous version.
    await client.cancelQueries({ queryKey: queryKey.value, exact: true });
    await policy.refetch();
  });
}
