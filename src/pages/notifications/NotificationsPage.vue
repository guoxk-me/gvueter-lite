<script setup lang="ts">
import { PageContainer } from '@/components/layout';

import { formatDateTime, isSafeInternalPath } from '@/utils';

import { computed, shallowRef } from 'vue';
import { useRouter } from 'vue-router';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { CheckCheck, ExternalLink } from '@lucide/vue';
import { toast } from 'vue-sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DataTable,
  TableRowActions,
  type DataTableColumn,
  type TableQuery,
  type TableRequest,
  type TableRowAction,
} from '@/components/table';
import type { FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';
import { useNoticeCategories } from '@/features/notifications/use-notice-categories';
import {
  deleteMyNotification,
  listMyNotifications,
  getUnreadNotificationCount,
  notificationQueryKeys,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type NotificationItem,
  type NotificationReadStatusFilter,
} from '@/api/notifications';

interface NotificationSearch {
  keyword: string;
  status: NotificationReadStatusFilter;
  category: string | null;
}

const { t } = useAppI18n();
const router = useRouter();
const queryClient = useQueryClient();
const runtime = useQueryRuntime();

const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const markingAll = shallowRef(false);
// AI modified: retain the selected notification through the dialog exit animation.
const detailOpen = shallowRef(false);
const activeDetail = shallowRef<NotificationItem | null>(null);
// AI modified: share the header count across navigation, including fresh list-cache hits.
const unreadQuery = useQuery({
  queryKey: computed(() => notificationQueryKeys.unreadCount(authContextKey.value)),
  queryFn: ({ signal }) => getUnreadNotificationCount(signal),
  enabled: computed(() => Boolean(authContextKey.value)),
});
const currentUnreadCount = computed(() => unreadQuery.data.value ?? 0);

const { categoryOptions, getCategoryLabel, getCategoryBadgeVariant, getCategoryBadgeClass } =
  useNoticeCategories(authContextKey);

const statusOptions = computed(() => [
  { label: t('notifications.tabs.all'), value: 'all' as const },
  { label: t('notifications.tabs.unread'), value: 'unread' as const },
  { label: t('notifications.tabs.read'), value: 'read' as const },
]);

const searchFields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.notifications.search.keyword'),
        control: 'input',
        props: { placeholder: t('pages.notifications.search.keywordPlaceholder') },
      },
      {
        name: 'status',
        label: t('pages.notifications.search.status'),
        control: 'select',
        props: { options: statusOptions.value },
      },
      {
        name: 'category',
        label: t('pages.notifications.search.category'),
        control: 'select',
        props: {
          options: categoryOptions.value,
          placeholder: t('pages.notifications.search.categoryPlaceholder'),
          nullable: true,
        },
      },
    ] as const satisfies readonly FormField<NotificationSearch>[],
);

const searchDefaults: NotificationSearch = {
  keyword: '',
  status: 'all',
  category: null,
};

const columns = computed<readonly DataTableColumn<NotificationItem>[]>(() => [
  {
    id: 'title',
    title: t('pages.notifications.columns.title'),
    field: 'title',
    minWidth: 260,
  },
  {
    id: 'category',
    title: t('pages.notifications.columns.category'),
    field: 'category',
    width: 120,
    exportValue: (row) => getCategoryLabel(row.category),
  },
  {
    id: 'status',
    title: t('pages.notifications.columns.status'),
    field: 'isRead',
    width: 96,
    exportValue: (row) =>
      row.isRead ? t('notifications.statusRead') : t('notifications.statusUnread'),
  },
  {
    id: 'senderName',
    title: t('pages.notifications.columns.sender'),
    field: 'senderName',
    width: 120,
  },
  {
    id: 'createdAt',
    title: t('pages.notifications.columns.time'),
    field: 'createdAt',
    width: 165,
    exportValue: (row) => formatDateTime(row.createdAt),
  },
  {
    id: 'actions',
    title: t('common.actions'),
    width: 180,
    // AI modified: use the shared table's fixed-column setting.
    fixed: 'right',
    hideable: false,
    exportable: false,
  },
]);

const query = (
  request: TableRequest<NotificationSearch, undefined>,
): TableQuery<NotificationItem> => ({
  queryKey: [
    ...notificationQueryKeys.list(authContextKey.value),
    request.search.keyword.trim(),
    request.search.status,
    request.search.category ?? '',
    request.page,
    request.pageSize,
  ],
  queryFn: async ({ signal }) => {
    const result = await listMyNotifications(
      {
        keyword: request.search.keyword,
        status: request.search.status,
        category: request.search.category ?? undefined,
        page: request.page,
        pageSize: request.pageSize,
      },
      signal,
    );
    return {
      records: result.records,
      total: result.total,
    };
  },
});

async function invalidateNotificationQueries() {
  await queryClient.invalidateQueries({
    queryKey: notificationQueryKeys.all(authContextKey.value),
  });
}

const inFlightReadIds = new Set<string>();
function openDetail(row: NotificationItem) {
  activeDetail.value = row;
  detailOpen.value = true;
  if (!row.isRead) void handleMarkRead(row, false);
}

async function handleMarkRead(row: NotificationItem, showSuccess = true) {
  if (inFlightReadIds.has(row.id)) return;
  inFlightReadIds.add(row.id);
  const generation = runtime.generation.value;
  try {
    await markNotificationAsRead(row.id);
    if (generation !== runtime.generation.value) return;
    if (showSuccess) toast.success(t('notifications.markReadSuccess'));
    await invalidateNotificationQueries();
  } catch {
    if (generation === runtime.generation.value) toast.error(t('notifications.markReadFailed'));
  } finally {
    inFlightReadIds.delete(row.id);
  }
}

async function handleMarkAllRead() {
  if (markingAll.value || currentUnreadCount.value === 0) return;
  markingAll.value = true;
  try {
    await markAllNotificationsAsRead();
    toast.success(t('notifications.markAllReadSuccess'));
    await invalidateNotificationQueries();
  } catch {
    toast.error(t('notifications.markAllReadFailed'));
  } finally {
    markingAll.value = false;
  }
}

async function handleDelete(row: NotificationItem) {
  await deleteMyNotification(row.id);
  toast.success(t('notifications.deleteSuccess'));
  await invalidateNotificationQueries();
}

function getRowActions(row: NotificationItem): readonly TableRowAction[] {
  const actions: TableRowAction[] = [
    {
      id: 'view',
      label: t('pages.notifications.actions.view'),
      onClick: () => openDetail(row),
    },
  ];
  if (!row.isRead) {
    actions.push({
      id: 'mark-read',
      label: t('pages.notifications.actions.markRead'),
      onClick: () => handleMarkRead(row),
    });
  }
  actions.push({
    id: 'delete',
    label: t('common.delete'),
    variant: 'destructive',
    confirm: {
      title: t('pages.notifications.deleteConfirmTitle'),
      description: t('pages.notifications.deleteConfirmDescription', { title: row.title }),
      confirmLabel: t('common.delete'),
    },
    onClick: () => handleDelete(row),
  });
  return actions;
}

function handleJumpToLink(linkUrl: string) {
  detailOpen.value = false;
  if (isSafeInternalPath(linkUrl)) {
    void router.push(linkUrl);
  }
}
</script>

<template>
  <PageContainer as="div">
    <DataTable
      fill-height
      class="min-w-0 rounded-xl bg-card text-[13px]"
      table-id="personal-notifications"
      :label="t('notifications.title')"
      :query="query"
      :columns="columns"
      :search-fields="searchFields"
      :search-defaults="searchDefaults"
      search-summary
      :page-size="20"
      :page-size-options="[10, 20, 50]"
    >
      <template #toolbar>
        <div class="flex min-w-0 flex-1 items-center justify-between gap-3 max-md:basis-full">
          <p class="shrink-0 text-sm font-semibold">{{ t('notifications.title') }}</p>
          <Button
            variant="outline"
            size="sm"
            class="gap-1.5"
            :disabled="currentUnreadCount === 0 || markingAll"
            @click="handleMarkAllRead"
          >
            <CheckCheck class="size-4" aria-hidden="true" />
            <span>{{ t('notifications.markAllRead') }}</span>
          </Button>
        </div>
      </template>

      <template #cell-title="{ row }">
        <Button
          variant="link"
          class="h-auto justify-start gap-2 p-0 text-left font-normal whitespace-normal text-foreground"
          @click="openDetail(row)"
        >
          <span
            v-if="!row.isRead"
            class="size-2 shrink-0 rounded-full bg-primary"
            aria-hidden="true"
          />
          <span :class="row.isRead ? 'text-muted-foreground' : 'font-semibold text-foreground'">
            {{ row.title }}
          </span>
        </Button>
      </template>

      <template #cell-category="{ row }">
        <Badge
          :variant="getCategoryBadgeVariant(row.category)"
          :class="getCategoryBadgeClass(row.category)"
        >
          {{ getCategoryLabel(row.category) }}
        </Badge>
      </template>

      <template #cell-status="{ row }">
        <Badge :variant="row.isRead ? 'secondary' : 'default'">
          {{ row.isRead ? t('notifications.statusRead') : t('notifications.statusUnread') }}
        </Badge>
      </template>

      <template #cell-createdAt="{ row }">
        <span class="font-mono text-xs text-muted-foreground">
          {{ formatDateTime(row.createdAt) }}
        </span>
      </template>

      <template #cell-actions="{ row }">
        <TableRowActions :actions="getRowActions(row)" :row-label="row.title" />
      </template>
    </DataTable>

    <Dialog v-model:open="detailOpen">
      <DialogContent class="sm:max-w-lg">
        <template v-if="activeDetail">
          <DialogHeader>
            <div class="mb-1 flex items-center gap-2">
              <Badge
                :variant="getCategoryBadgeVariant(activeDetail.category)"
                :class="getCategoryBadgeClass(activeDetail.category)"
              >
                {{ getCategoryLabel(activeDetail.category) }}
              </Badge>
              <span class="text-xs text-muted-foreground">
                {{ activeDetail.senderName }} · {{ formatDateTime(activeDetail.createdAt) }}
              </span>
            </div>
            <DialogTitle>{{ activeDetail.title }}</DialogTitle>
            <DialogDescription class="sr-only">
              {{ t('notifications.detailDescription') }}
            </DialogDescription>
          </DialogHeader>
          <div
            class="max-h-[60dvh] overflow-y-auto break-words whitespace-pre-wrap rounded-lg bg-muted/40 p-4 text-sm leading-relaxed text-foreground"
          >
            {{ activeDetail.content }}
          </div>
          <DialogFooter class="gap-2">
            <Button
              v-if="isSafeInternalPath(activeDetail.linkUrl)"
              variant="outline"
              class="gap-1.5"
              @click="handleJumpToLink(activeDetail.linkUrl)"
            >
              <ExternalLink class="size-3.5" aria-hidden="true" />
              <span>{{ t('notifications.openLink') }}</span>
            </Button>
            <Button @click="detailOpen = false">{{ t('common.close') }}</Button>
          </DialogFooter>
        </template>
      </DialogContent>
    </Dialog>
  </PageContainer>
</template>
