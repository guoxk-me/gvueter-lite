<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import { Plus } from '@lucide/vue';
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
  type DataTableHandle,
  type TableQuery,
  type TableRequest,
  type TableRowAction,
} from '@/components/table';
import {
  FormDrawer,
  type EditorContext,
  type FormField,
  type SelectPaginatedOptionsSource,
} from '@/components/form';
import { useAppI18n } from '@/locales';
import { confirmWrite, writeFingerprint } from '@/query/confirmed-write';
import { hasWriteReceipt } from '@/api/auth';
import { useQueryRuntime } from '@/query/runtime';
import { listDepartmentTree, toDepartmentTreeOptions } from '@/api/departments';
import { listDictOptions, type DictOption } from '@/api/dicts';
import {
  deleteAnnouncement,
  listAnnouncements,
  listAnnouncementRecipients,
  publishAnnouncement,
  type AnnouncementItem,
  type AnnouncementTargetScope,
} from '@/api/notifications';

interface AnnouncementSearch {
  keyword: string;
  category: string | null;
}

interface AnnouncementFormValues {
  title: string;
  category: string;
  targetScope: AnnouncementTargetScope;
  targetRoleIds: string[];
  targetDepartmentIds: string[];
  targetUserIds: string[];
  linkUrl: string;
  content: string;
}

const { t } = useAppI18n();
const queryClient = useQueryClient();
const runtime = useQueryRuntime();
const tableRef = useTemplateRef<DataTableHandle<AnnouncementItem>>('tableRef');

const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const drawerOpen = shallowRef(false);
const drawerContext = shallowRef<EditorContext>({ mode: 'create' });
const activeDetail = shallowRef<AnnouncementItem | null>(null);

const noticeTypeDictQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'dict-options', 'notice_type']),
  queryFn: ({ signal }) => listDictOptions('notice_type', signal),
  enabled: computed(() => Boolean(authContextKey.value)),
  staleTime: 5 * 60_000,
});

const departmentsQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'departments-tree', 'enabled']),
  queryFn: ({ signal }) => listDepartmentTree({ includeDisabled: false }, signal),
  enabled: computed(() => Boolean(authContextKey.value)),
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

type RecipientPage = Awaited<ReturnType<typeof listAnnouncementRecipients>>;
function recipientOptions(
  scope: 'roles' | 'users',
): SelectPaginatedOptionsSource<
  string,
  AnnouncementFormValues,
  RecipientPage['records'][number],
  number,
  RecipientPage
> {
  // Query the announcement-scoped directory only when the picker is used.
  return {
    mode: 'paginated',
    remoteSearch: true,
    query: ({ keyword }) => ({
      queryKey: [authContextKey.value, 'announcement-recipients', scope, keyword],
      initialPageParam: 1,
      queryFn: ({ pageParam, signal }) =>
        listAnnouncementRecipients(scope, keyword, pageParam, signal),
      getNextPageParam: (last, pages) => {
        const loaded = pages.reduce((count, page) => count + page.records.length, 0);
        return last.records.length > 0 && loaded < last.total ? pages.length + 1 : undefined;
      },
    }),
  };
}
const roleRecipients = recipientOptions('roles');
const userRecipients = recipientOptions('users');

const departmentTreeOptions = computed(() =>
  toDepartmentTreeOptions(departmentsQuery.data.value ?? []),
);

const scopeOptions = computed(() => [
  { label: t('pages.system.announcements.scopes.all'), value: 'all' as const },
  { label: t('pages.system.announcements.scopes.roles'), value: 'roles' as const },
  { label: t('pages.system.announcements.scopes.departments'), value: 'departments' as const },
  { label: t('pages.system.announcements.scopes.users'), value: 'users' as const },
]);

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
    authContextKey.value,
    'admin',
    'announcements',
    request.search.keyword.trim(),
    request.search.category ?? '',
    request.page,
    request.pageSize,
  ],
  queryFn: async ({ signal }) => {
    const result = await listAnnouncements(
      {
        keyword: request.search.keyword,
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

const formFields = computed(
  () =>
    [
      {
        name: 'title',
        label: t('pages.system.announcements.form.title'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.announcements.validation.titleRequired'))
          .max(120, t('pages.system.announcements.validation.titleMax')),
        props: { placeholder: t('pages.system.announcements.form.titlePlaceholder') },
      },
      {
        name: 'category',
        label: t('pages.system.announcements.form.category'),
        control: 'select',
        rule: z.string().trim().min(1, t('pages.system.announcements.validation.categoryRequired')),
        props: {
          options: categoryOptions.value,
          placeholder: t('pages.system.announcements.form.categoryPlaceholder'),
        },
      },
      {
        name: 'targetScope',
        label: t('pages.system.announcements.form.scope'),
        control: 'radio-group',
        props: {
          options: scopeOptions.value,
          orientation: 'horizontal',
        },
      },
      {
        name: 'targetRoleIds',
        label: t('pages.system.announcements.form.targetRoles'),
        control: 'multi-select',
        hidden: (values) => values.targetScope !== 'roles',
        submitWhenHidden: true,
        props: {
          optionsSource: roleRecipients,
          searchable: true,
        },
      },
      {
        name: 'targetDepartmentIds',
        label: t('pages.system.announcements.form.targetDepartments'),
        control: 'tree-select',
        hidden: (values) => values.targetScope !== 'departments',
        submitWhenHidden: true,
        props: {
          nodes: departmentTreeOptions.value,
          multiple: true,
          placeholder: t('pages.system.announcements.form.targetDepartmentsPlaceholder'),
        },
      },
      {
        name: 'targetUserIds',
        label: t('pages.system.announcements.form.targetUsers'),
        control: 'multi-select',
        hidden: (values) => values.targetScope !== 'users',
        submitWhenHidden: true,
        props: {
          optionsSource: userRecipients,
          searchable: true,
        },
      },
      {
        name: 'linkUrl',
        label: t('pages.system.announcements.form.linkUrl'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .refine(
            (val) => !val || val.startsWith('/'),
            t('pages.system.announcements.validation.linkUrlInvalid'),
          ),
        props: { placeholder: t('pages.system.announcements.form.linkUrlPlaceholder') },
      },
      {
        name: 'content',
        label: t('pages.system.announcements.form.content'),
        control: 'textarea',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.announcements.validation.contentRequired'))
          .max(5000, t('pages.system.announcements.validation.contentMax')),
        props: {
          rows: 5,
          placeholder: t('pages.system.announcements.form.contentPlaceholder'),
        },
      },
    ] as const satisfies readonly FormField<AnnouncementFormValues>[],
);

async function loadAnnouncementForm(): Promise<AnnouncementFormValues> {
  return {
    title: '',
    category: 'announcement',
    targetScope: 'all',
    targetRoleIds: [],
    targetDepartmentIds: [],
    targetUserIds: [],
    linkUrl: '',
    content: '',
  };
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

async function invalidateNotificationQueries() {
  await queryClient.invalidateQueries({
    predicate: (entry) => Array.isArray(entry.queryKey) && entry.queryKey.includes('notifications'),
  });
}

function openCreateDrawer() {
  drawerContext.value = { mode: 'create' };
  drawerOpen.value = true;
}

async function handleSubmit(values: AnnouncementFormValues) {
  const targetIds =
    values.targetScope === 'roles'
      ? values.targetRoleIds
      : values.targetScope === 'departments'
        ? values.targetDepartmentIds
        : values.targetScope === 'users'
          ? values.targetUserIds
          : [];
  if (values.targetScope === 'roles' && targetIds.length === 0) {
    toast.error(t('pages.system.announcements.validation.rolesRequired'));
    throw new Error(t('pages.system.announcements.validation.rolesRequired'));
  }
  if (values.targetScope === 'departments' && targetIds.length === 0) {
    toast.error(t('pages.system.announcements.validation.departmentsRequired'));
    throw new Error(t('pages.system.announcements.validation.departmentsRequired'));
  }
  if (values.targetScope === 'users' && targetIds.length === 0) {
    toast.error(t('pages.system.announcements.validation.usersRequired'));
    throw new Error(t('pages.system.announcements.validation.usersRequired'));
  }
  const announcement = {
    title: values.title.trim(),
    category: values.category.trim(),
    targetScope: values.targetScope,
    targetIds: [...new Set(targetIds)].sort(),
    linkUrl: values.linkUrl.trim() || null,
    content: values.content.trim(),
  };
  await confirmWrite(
    runtime,
    'publish-announcement',
    () => writeFingerprint(JSON.stringify(announcement)),
    (id, context) => publishAnnouncement(announcement, id, context),
    (id, context) => hasWriteReceipt('publish-announcement', id, context),
  );
  toast.success(t('pages.system.announcements.publishSuccess'));
  await invalidateNotificationQueries();
  await tableRef.value?.refresh();
}

async function handleDelete(row: AnnouncementItem) {
  try {
    await deleteAnnouncement(row.id);
    toast.success(t('pages.system.announcements.deleteSuccess'));
    await invalidateNotificationQueries();
    await tableRef.value?.refresh();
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
        activeDetail.value = row;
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
  <div class="mx-auto flex w-full min-h-0 min-w-0 max-w-[1440px] flex-1 flex-col gap-4">
    <DataTable
      ref="tableRef"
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
          <Button size="sm" class="gap-1.5" @click="openCreateDrawer">
            <Plus class="size-4" aria-hidden="true" />
            <span>{{ t('pages.system.announcements.publishButton') }}</span>
          </Button>
        </div>
      </template>

      <template #cell-title="{ row }">
        <Button
          variant="link"
          class="h-auto justify-start p-0 text-left font-medium whitespace-normal text-foreground"
          @click="activeDetail = row"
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

    <FormDrawer
      v-model:open="drawerOpen"
      :context="drawerContext"
      :title="t('pages.system.announcements.drawerTitle')"
      :description="t('pages.system.announcements.drawerDescription')"
      :fields="formFields"
      :load="loadAnnouncementForm"
      :submit="handleSubmit"
    />

    <Dialog :open="Boolean(activeDetail)" @update:open="(open) => !open && (activeDetail = null)">
      <DialogContent v-if="activeDetail" class="sm:max-w-lg">
        <DialogHeader>
          <div class="mb-1 flex flex-wrap items-center gap-2">
            <Badge
              :variant="getCategoryBadgeVariant(activeDetail.category)"
              :class="getCategoryBadgeClass(activeDetail.category)"
            >
              {{ getCategoryLabel(activeDetail.category) }}
            </Badge>
            <Badge variant="outline">{{ getScopeLabel(activeDetail.targetScope) }}</Badge>
            <span class="text-xs text-muted-foreground">
              {{
                t('pages.system.announcements.detailReadStats', {
                  read: activeDetail.readCount,
                  total: activeDetail.recipientCount,
                })
              }}
            </span>
          </div>
          <DialogTitle>{{ activeDetail.title }}</DialogTitle>
          <DialogDescription>
            {{ activeDetail.senderName }} · {{ formatDateTime(activeDetail.createdAt) }}
          </DialogDescription>
        </DialogHeader>
        <div
          class="whitespace-pre-wrap rounded-lg bg-muted/40 p-4 text-sm leading-relaxed text-foreground"
        >
          {{ activeDetail.content }}
        </div>
        <DialogFooter>
          <Button @click="activeDetail = null">{{ t('common.close') }}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
