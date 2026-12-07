<script setup lang="ts">
import { formatDateTime } from '@/utils';
import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';
import { authQueryKeys, listOwnActivity } from '@/api/auth';

// AI modified: The active tab owns its query and retry state.
const { t } = useAppI18n();
const runtime = useQueryRuntime();
const authContextKey = computed(() => runtime.identity.value?.context ?? '');
function getActionLabel(action: string): string {
  const key = `pages.system.auditLogs.actions.${action}`;
  const translated = t(key);
  return translated === key ? action : translated;
}
const activityQuery = useQuery({
  queryKey: computed(() => authQueryKeys.activity(authContextKey.value)),
  queryFn: ({ signal }) => listOwnActivity({ page: 1, pageSize: 15 }, signal),
  enabled: computed(() => Boolean(authContextKey.value)),
});
</script>

<template>
  <div>
    <h3 class="text-sm font-semibold text-foreground">
      {{ t('pages.profile.tabs.activity') }}
    </h3>
    <p class="mt-1 text-xs text-muted-foreground">
      {{ t('pages.profile.activityDescription') }}
    </p>
  </div>

  <div v-if="activityQuery.isPending.value" class="space-y-2">
    <Skeleton v-for="idx in 4" :key="idx" class="h-14 w-full rounded-lg" />
  </div>

  <div
    v-else-if="activityQuery.isError.value"
    role="alert"
    class="flex items-center justify-center gap-2 p-4 text-sm"
  >
    {{ t('form.loadFailed') }}
    <Button
      size="sm"
      variant="outline"
      :disabled="activityQuery.isFetching.value"
      @click="activityQuery.refetch()"
      >{{ t('common.retry') }}</Button
    >
  </div>
  <p
    v-else-if="!(activityQuery.data.value?.records.length ?? 0)"
    class="rounded-lg border border-dashed border-border/60 py-10 text-center text-xs text-muted-foreground"
  >
    {{ t('pages.profile.emptyActivity') }}
  </p>

  <ul v-else class="divide-y divide-border/60 rounded-lg border border-border/60">
    <li
      v-for="record in activityQuery.data.value?.records ?? []"
      :key="record.id"
      class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
    >
      <div class="min-w-0 space-y-1">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-sm font-medium text-foreground">
            {{ getActionLabel(record.action) }}
          </span>
          <Badge :variant="record.status === 'success' ? 'secondary' : 'destructive'">
            {{
              record.status === 'success'
                ? t('pages.system.auditLogs.statusSuccess')
                : t('pages.system.auditLogs.statusFailure')
            }}
          </Badge>
        </div>
        <p class="truncate text-xs text-muted-foreground">
          IP: {{ record.ipAddress || '—' }} · {{ record.targetLabel || record.targetType }}
        </p>
      </div>
      <span class="shrink-0 font-mono text-xs text-muted-foreground">
        {{ formatDateTime(record.createdAt) }}
      </span>
    </li>
  </ul>
</template>
