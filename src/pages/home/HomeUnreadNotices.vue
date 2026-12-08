<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { listMyNotifications, notificationQueryKeys } from '@/api/notifications';
import { useQueryRuntime } from '@/query/runtime';
import { useTabActive } from '@/composables/use-tab-lifecycle';
import { useAppI18n } from '@/locales';
import { Button } from '@/components/ui/button';
const { t } = useAppI18n();
const runtime = useQueryRuntime();
const active = useTabActive();
// AI modified: use the same unread list as the bell so SSE invalidation refreshes both surfaces.
const unread = useQuery({
  queryKey: computed(() =>
    notificationQueryKeys.popover(runtime.identity.value?.context, 'unread'),
  ),
  queryFn: ({ signal }) => listMyNotifications({ status: 'unread', page: 1, pageSize: 6 }, signal),
  enabled: computed(() => !!runtime.identity.value && active.value),
});
</script>
<template>
  <section class="rounded-xl border bg-card p-5">
    <h3 class="mb-3 text-sm font-semibold">{{ t('shell.unreadWork') }}</h3>
    <div v-if="unread.isError.value" role="alert">
      {{ t('form.loadFailed') }}
      <Button
        variant="outline"
        size="sm"
        :disabled="unread.isFetching.value"
        @click="unread.refetch()"
        >{{ t('common.retry') }}</Button
      >
    </div>
    <p v-else-if="unread.isPending.value" role="status">{{ t('common.loading') }}</p>
    <ul v-else-if="unread.data.value?.records.length" class="divide-y">
      <li v-for="notice in unread.data.value.records" :key="notice.id">
        <RouterLink
          class="block py-2 text-sm hover:underline"
          :to="{ name: 'notifications', query: { notice: notice.id } }"
          >{{ notice.title }}</RouterLink
        >
      </li>
    </ul>
    <p v-else class="text-sm text-muted-foreground">{{ t('shell.noUnread') }}</p>
  </section>
</template>
