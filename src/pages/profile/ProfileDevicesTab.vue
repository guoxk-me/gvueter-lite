<script setup lang="ts">
import { formatDateTime } from '@/utils';
import { computed, useTemplateRef } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { LogOut } from '@lucide/vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import RevokeSessionsDialog from '@/features/sessions/RevokeSessionsDialog.vue';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';
import { authQueryKeys, listAuthSessions } from '@/api/auth';

// AI modified: The active tab owns its query and retry state.
const { t } = useAppI18n();
const runtime = useQueryRuntime();
const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const revokeDialog = useTemplateRef<InstanceType<typeof RevokeSessionsDialog>>('revokeDialog');
const isMutating = computed(() => revokeDialog.value?.isBusy ?? false);
// AI modified: revocations must invalidate the same list used by the dashboard and top bar.
const sessionsQuery = useQuery({
  queryKey: computed(() => authQueryKeys.sessions(authContextKey.value)),
  queryFn: ({ signal }) => listAuthSessions(signal),
  enabled: computed(() => Boolean(authContextKey.value)),
});

const otherSessionsCount = computed(
  () => sessionsQuery.data.value?.records.filter((session) => !session.current).length ?? 0,
);
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div>
      <h3 class="text-sm font-semibold text-foreground">
        {{ t('pages.profile.tabs.devices') }}
      </h3>
      <p class="mt-1 text-xs text-muted-foreground">
        {{ t('pages.profile.devicesDescription') }}
      </p>
    </div>
    <Button
      variant="outline"
      size="sm"
      class="gap-1.5"
      :disabled="isMutating || !otherSessionsCount"
      @click="revokeDialog?.ask({ kind: 'others', count: otherSessionsCount })"
    >
      <LogOut class="size-3.5" aria-hidden="true" />
      <span>{{ t('pages.profile.revokeOtherDevices') }}</span>
    </Button>
  </div>

  <div v-if="sessionsQuery.isPending.value" class="space-y-2">
    <Skeleton v-for="idx in 3" :key="idx" class="h-16 w-full rounded-lg" />
  </div>

  <div
    v-else-if="sessionsQuery.isError.value"
    role="alert"
    class="flex items-center justify-center gap-2 p-4 text-sm"
  >
    {{ t('form.loadFailed') }}
    <Button
      size="sm"
      variant="outline"
      :disabled="sessionsQuery.isFetching.value"
      @click="sessionsQuery.refetch()"
      >{{ t('common.retry') }}</Button
    >
  </div>
  <ul v-else class="divide-y divide-border/60 rounded-lg border border-border/60">
    <li
      v-for="item in sessionsQuery.data.value?.records ?? []"
      :key="item.id"
      class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
    >
      <div class="min-w-0 space-y-1">
        <div class="flex items-center gap-2">
          <span class="truncate text-sm font-medium text-foreground">
            {{ item.ipAddress || '127.0.0.1' }}
          </span>
          <Badge v-if="item.current" variant="default" class="text-[11px]">
            {{ t('pages.profile.currentDevice') }}
          </Badge>
          <Badge v-if="item.remember" variant="secondary" class="text-[11px]">
            {{ t('pages.profile.remembered') }}
          </Badge>
        </div>
        <p class="truncate text-xs text-muted-foreground">{{ item.userAgent }}</p>
        <p class="font-mono text-[11px] text-muted-foreground">
          {{ t('pages.profile.lastActive', { time: formatDateTime(item.lastActiveAt) }) }}
        </p>
      </div>
      <Button
        v-if="!item.current"
        variant="outline"
        size="sm"
        :disabled="isMutating"
        @click="revokeDialog?.ask({ kind: 'single', id: item.id })"
      >
        {{ t('pages.profile.revokeDevice') }}
      </Button>
    </li>
  </ul>
  <RevokeSessionsDialog ref="revokeDialog" />
</template>
