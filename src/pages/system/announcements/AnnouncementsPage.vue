<script setup lang="ts">
import AnnouncementPublishDrawer from './AnnouncementPublishDrawer.vue';
import AnnouncementDetailDialog from './AnnouncementDetailDialog.vue';
import { PageContainer } from '@/components/layout';
import { formatDateTime } from '@/utils';
import { computed, shallowRef } from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
import { toast } from 'vue-sonner';
import { Plus } from '@lucide/vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DataTable,
  TableRowActions,
  type DataTableColumn,
  type TableQuery,
  type TableRequest,
  type TableRowAction,
} from '@/components/table';
import { type FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';
import { useNoticeCategories } from '@/features/notifications/use-notice-categories';
import {
  notificationQueryKeys,
  deleteAnnouncement,
  listAnnouncements,
  type AnnouncementItem,
  type AnnouncementTargetScope,
} from '@/api/notifications';

interface AnnouncementSearch {
  keyword: string;
  category: string | null;
}

const { t } = useAppI18n();
const queryClient = useQueryClient();
const runtime = useQueryRuntime();

const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const drawerOpen = shallowRef(false);

// AI modified: keep the displayed announcement through the dialog's exit animation.
const detailOpen = shallowRef(false);
function showDetail(announcement: AnnouncementItem) {
  activeDetail.value = announcement;
  detailOpen.value = true;
}
const activeDetail = shallowRef<AnnouncementItem | null>(null);

const { categoryOptions, getCategoryLabel, getCategoryBadgeVariant, getCategoryBadgeClass } =
  useNoticeCategories(authContextKey);

function getScopeLabel(scope: AnnouncementTargetScope): string {
  return t(`pages.system.announcements.scopes.${scope}`);
}

const searchFields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.system.announcements.search.keyword'),
        control: 'input',
        props: { placeholder: t('pages.system.announcements.search.keywordPlaceholder') },
      },
      {
        name: 'category',
        label: t('pages.system.announcements.search.category'),
        control: 'select',
        props: {
          options: categoryOptions.value,
          placeholder: t('pages.system.announcements.search.categoryPlaceholder'),
          nullable: true,
        },
      },
    ] as const satisfies readonly FormField<AnnouncementSearch>[],
);

const searchDefaults: AnnouncementSearch = {
  keyword: '',
  category: null,
};

const columns = computed<readonly DataTableColumn<AnnouncementItem>[]>(() => [
  {
    id: 'title',
    title: t('pages.system.announcements.columns.title'),
    field: 'title',
    minWidth: 220,
  },
  {
    id: 'category',
    title: t('pages.system.announcements.columns.category'),
    field: 'category',
    width: 120,
    exportValue: (row) => getCategoryLabel(row.category),
  },
  {
    id: 'targetScope',
    title: t('pages.system.announcements.columns.scope'),
    field: 'targetScope',
    width: 110,
    exportValue: (row) => getScopeLabel(row.targetScope),
  },
  {
    id: 'readProgress',
    title: t('pages.system.announcements.columns.readProgress'),
    field: 'readCount',
    width: 120,
    exportValue: (row) => `${row.readCount} / ${row.recipientCount}`,
  },
  {
    id: 'senderName',
    title: t('pages.system.announcements.columns.sender'),
    field: 'senderName',
    width: 120,
  },
  {
    id: 'createdAt',
    title: t('pages.system.announcements.columns.time'),
    field: 'createdAt',
    width: 165,
    exportValue: (row) => formatDateTime(row.createdAt),
  },
  {
    id: 'actions',
    title: t('common.actions'),
    width: 150,
    // AI modified: use the shared table's fixed-column setting.
    fixed: 'right',
    hideable: false,
    exportable: false,
  },
]);

const query = (
  request: TableRequest<AnnouncementSearch, undefined>,
): TableQuery<AnnouncementItem> => ({
  queryKey: [
    ...notificationQueryKeys.announcements(authContextKey.value),
    request.search.keyword.trim(),
    request.search.category ?? '',
    request.page,
    request.pageSize,
  ],
  queryFn: ({ signal }) =>
    listAnnouncements(
      {
        keyword: request.search.keyword,
        category: request.search.category ?? undefined,
        page: request.page,
        pageSize: request.pageSize,
      },
      signal,
    ),
});

async function refreshAnnouncements() {
  // AI modified: publishing and withdrawing affect every cached announcement filter and the recipient inbox.
  const context = authContextKey.value;
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: notificationQueryKeys.announcements(context) }),
    queryClient.invalidateQueries({ queryKey: notificationQueryKeys.all(context) }),
  ]);
}

async function handleDelete(row: AnnouncementItem) {
  try {
    await deleteAnnouncement(row.id);
    toast.success(t('pages.system.announcements.deleteSuccess'));
    await refreshAnnouncements();
  } catch {
    toast.error(t('pages.system.announcements.deleteFailed'));
  }
}

function getRowActions(row: AnnouncementItem): readonly TableRowAction[] {
  return [
    {
      id: 'view',
      label: t('pages.system.announcements.actions.view'),
      onClick: () => {
        showDetail(row);
      },
    },
    {
      id: 'delete',
      label: t('pages.system.announcements.actions.withdraw'),
      variant: 'destructive',
      confirm: {
        title: t('pages.system.announcements.deleteConfirmTitle'),
        description: t('pages.system.announcements.deleteConfirmDescription', {
          title: row.title,
        }),
        confirmLabel: t('pages.system.announcements.actions.withdraw'),
      },
      onClick: () => handleDelete(row),
    },
  ];
}
</script>

<template>
  <PageContainer as="div">
    <DataTable
      fill-height
      class="min-w-0 rounded-xl bg-card text-[13px]"
      table-id="system-announcements"
      :label="t('nav.pages.announcements')"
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
          <p class="shrink-0 text-sm font-semibold">{{ t('nav.pages.announcements') }}</p>
          <Button size="sm" class="gap-1.5" @click="drawerOpen = true">
            <Plus class="size-4" aria-hidden="true" />
            <span>{{ t('pages.system.announcements.publishButton') }}</span>
          </Button>
        </div>
      </template>

      <template #cell-title="{ row }">
        <Button
          variant="link"
          class="h-auto justify-start p-0 text-left font-medium whitespace-normal text-foreground"
          @click="showDetail(row)"
        >
          {{ row.title }}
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

      <template #cell-targetScope="{ row }">
        <Badge variant="outline">{{ getScopeLabel(row.targetScope) }}</Badge>
      </template>

      <template #cell-readProgress="{ row }">
        <span class="font-mono text-xs text-muted-foreground">
          {{ row.readCount }} / {{ row.recipientCount }}
        </span>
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

    <AnnouncementPublishDrawer
      v-model:open="drawerOpen"
      :category-options="categoryOptions"
      :on-published="refreshAnnouncements"
    />
    <AnnouncementDetailDialog
      v-if="activeDetail"
      v-model:open="detailOpen"
      :active-detail="activeDetail"
      :category-label="getCategoryLabel(activeDetail.category)"
      :category-class="getCategoryBadgeClass(activeDetail.category)"
      :category-variant="getCategoryBadgeVariant(activeDetail.category)"
      :scope-label="getScopeLabel(activeDetail.targetScope)"
    />
  </PageContainer>
</template>
