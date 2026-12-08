<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { PageContainer } from '@/components/layout';
import { formatDateTime } from '@/utils';
import { importUsers, userColumns, userImportSchema } from '@/api/imports';
import { computed, shallowRef, useTemplateRef } from 'vue';
import { useInfiniteQuery, useQuery } from '@tanstack/vue-query';
import { useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import { Plus, Shield } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  TableImportDialog,
  DataTable,
  TableRowActions,
  type DataTableColumn,
  type DataTableHandle,
  type TableQuery,
  type TableRequest,
  type TableRowAction,
} from '@/components/table';
import {
  type EditorContext,
  type FormField,
  type SelectPaginatedOptionsSource,
} from '@/components/form';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { usePageRefresh, useTabActive, useTabModal } from '@/composables/use-tab-lifecycle';
import { z } from 'zod';
import { useWebMcpTool } from '@/composables/webmcp/use-webmcp-tool';
import { useQueryRuntime } from '@/query/runtime';
import {
  departmentsQueryKeys,
  listDepartmentTree,
  toDepartmentTreeOptions,
} from '@/api/departments';
import {
  rolesQueryKeys,
  getRole,
  listRoles,
  type RoleListResult,
  type RoleRecord,
} from '@/api/roles';
import {
  usersQueryKeys,
  deleteUser,
  listUsers,
  resetUserPassword,
  type AdminUser,
} from '@/api/users';
import UserEditDrawer from './UserEditDrawer.vue';
import UserTempPasswordDialog from './UserTempPasswordDialog.vue';
interface UserSearch {
  keyword: string;
  roleId: string | null;
  departmentId: string | null;
  enabledOnly: boolean;
}

const { t } = useAppI18n();
const router = useRouter();
const session = useSession();
const runtime = useQueryRuntime();
const tableRef = useTemplateRef<DataTableHandle<AdminUser>>('tableRef');

const drawerOpen = shallowRef(false);
// AI modified: only the identity that opened this page may inspect its live table selection.
const pageIdentity = session.identity.value?.context;
useWebMcpTool(
  {
    name: 'gvueter_users_page_state',
    description:
      'Read loading, selection, table density and editor visibility on the active Users page.',
    inputSchema: z.strictObject({}),
    annotations: { readOnlyHint: true },
    execute() {
      const table = tableRef.value;
      const selectedIds = table?.selectedIds ?? [];
      return {
        isLoading: table?.isLoading ?? false,
        isFetching: table?.isFetching ?? false,
        density: table?.density ?? null,
        selectedCount: selectedIds.length,
        selectedIds,
        drawerOpen: drawerOpen.value,
      };
    },
  },
  {
    enabled: () =>
      Boolean(pageIdentity) &&
      session.identity.value?.context === pageIdentity &&
      !session.account.value?.mustChangePassword &&
      session.can({ superAdminOnly: true }),
  },
);
const drawerContext = shallowRef<EditorContext>({ mode: 'create' });

// AI modified: transfer focus to the credential dialog after the drawer restores focus.
const showPasswordAfterDrawerClose = shallowRef(false);
const tempPasswordDialogOpen = shallowRef(false);
const tempPasswordInfo = shallowRef<{
  username: string;
  password: string;
  mode: 'create' | 'reset';
} | null>(null);

// AI modified: both role pickers search the full directory and share its first page.
function roleDirectory(keyword: string) {
  return {
    queryKey: [...rolesQueryKeys.options(runtime.identity.value?.context ?? ''), keyword],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }: { pageParam: number; signal?: AbortSignal }) =>
      listRoles({ keyword, page: pageParam, pageSize: 20 }, signal),
    getNextPageParam: (last: RoleListResult, pages: readonly RoleListResult[]) =>
      last.records.length && pages.length * 20 < last.total ? pages.length + 1 : undefined,
  };
}
const isTabActive = useTabActive();
const hasIdentity = computed(() => Boolean(runtime.identity.value?.context));
const rolesQuery = useInfiniteQuery(
  computed(() => ({ ...roleDirectory(''), enabled: isTabActive.value && hasIdentity.value })),
);
const roleOptions: SelectPaginatedOptionsSource<
  string,
  unknown,
  RoleRecord,
  number,
  RoleListResult
> = {
  mode: 'paginated',
  remoteSearch: true,
  query: ({ keyword }) => roleDirectory(keyword),
  getOptionLabel: (role) => role.name,
  getOptionValue: (role) => role.id,
  resolveSelected: (ids) => ({
    queryKey: [
      ...rolesQueryKeys.options(runtime.identity.value?.context ?? ''),
      'selected',
      ...ids,
    ],
    queryFn: ({ signal }) => Promise.all(ids.map((id) => getRole(id, signal))),
  }),
};

const departmentsQuery = useQuery({
  enabled: computed(() => isTabActive.value && hasIdentity.value),
  queryKey: computed(() => [
    ...departmentsQueryKeys.tree(runtime.identity.value?.context ?? ''),
    'enabled',
  ]),
  queryFn: ({ signal }) => listDepartmentTree({ includeDisabled: false }, signal),
});

usePageRefresh(() => Promise.all([rolesQuery.refetch(), departmentsQuery.refetch()]));
useTabModal(tempPasswordDialogOpen);
const departmentTreeOptions = computed(() =>
  toDepartmentTreeOptions(departmentsQuery.data.value ?? []),
);

const searchFields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.system.users.search.keyword'),
        control: 'input',
        props: { placeholder: t('pages.system.users.search.keywordPlaceholder') },
      },
      {
        name: 'roleId',
        label: t('pages.system.users.search.role'),
        control: 'select',
        props: {
          optionsSource: roleOptions,
          placeholder: t('pages.system.users.search.rolePlaceholder'),
          nullable: true,
        },
      },
      {
        name: 'departmentId',
        label: t('pages.system.users.search.department'),
        control: 'tree-select',
        props: {
          nodes: departmentTreeOptions.value,
          placeholder: t('pages.system.users.search.departmentPlaceholder'),
          nullable: true,
        },
      },
      {
        name: 'enabledOnly',
        label: t('pages.system.users.search.enabledOnly'),
        control: 'switch',
      },
    ] as const satisfies readonly FormField<UserSearch>[],
);

const searchDefaults: UserSearch = {
  keyword: '',
  roleId: null,
  departmentId: null,
  enabledOnly: false,
};

const columns = computed<readonly DataTableColumn<AdminUser>[]>(() => [
  {
    id: 'user',
    title: t('pages.system.users.columns.user'),
    field: 'displayName',
    minWidth: 180,
    exportValue: (row) => `${row.displayName} (${row.username})`,
  },
  {
    id: 'email',
    title: t('pages.system.users.columns.email'),
    field: 'email',
    minWidth: 180,
    emptyText: '—',
  },
  {
    id: 'role',
    title: t('pages.system.users.columns.role'),
    field: 'roleName',
    width: 140,
  },
  {
    id: 'department',
    title: t('pages.system.users.columns.department'),
    field: 'departmentName',
    width: 140,
    emptyText: '—',
  },
  {
    id: 'status',
    title: t('pages.system.users.columns.status'),
    field: 'enabled',
    width: 170,
    exportValue: (row) =>
      row.enabled ? t('pages.system.users.statusEnabled') : t('pages.system.users.statusDisabled'),
  },
  {
    id: 'updatedAt',
    title: t('pages.system.users.columns.updatedAt'),
    field: 'updatedAt',
    width: 165,
    exportValue: (row) => formatDateTime(row.updatedAt),
  },
  {
    id: 'actions',
    title: t('pages.system.users.columns.actions'),
    width: 210,
    fixed: 'right',
    exportable: false,
  },
]);

const query = (request: TableRequest<UserSearch, undefined>): TableQuery<AdminUser> => ({
  queryKey: [
    ...usersQueryKeys.list(runtime.identity.value?.context ?? ''),
    request.search.keyword.trim(),
    request.search.roleId ?? '',
    request.search.departmentId ?? '',
    request.search.enabledOnly,
    request.page,
    request.pageSize,
  ],
  queryFn: ({ signal }) =>
    listUsers(
      {
        keyword: request.search.keyword,
        roleId: request.search.roleId ?? undefined,
        departmentId: request.search.departmentId ?? undefined,
        enabledOnly: request.search.enabledOnly,
        page: request.page,
        pageSize: request.pageSize,
      },
      signal,
    ),
});

function openCreate() {
  drawerContext.value = { mode: 'create' };
  drawerOpen.value = true;
}

function openEdit(user: AdminUser) {
  drawerContext.value = { mode: 'edit', id: user.id };
  drawerOpen.value = true;
}

const showPasswordAfterConfirmClose = shallowRef(false);

function openCreatedPassword() {
  if (!showPasswordAfterDrawerClose.value) return;
  showPasswordAfterDrawerClose.value = false;
  tempPasswordDialogOpen.value = true;
}

function openResetPassword(actionId: string) {
  if (actionId !== 'reset-password' || !showPasswordAfterConfirmClose.value) return;
  showPasswordAfterConfirmClose.value = false;
  tempPasswordDialogOpen.value = true;
}

// AI modified: user mutations also affect department member counts, tree rosters and pickers.
async function invalidateUsers() {
  const ctx = runtime.identity.value?.context ?? '';
  await Promise.all([
    runtime.client.invalidateQueries({ queryKey: usersQueryKeys.list(ctx) }),
    runtime.client.invalidateQueries({ queryKey: departmentsQueryKeys.tree(ctx) }),
    runtime.client.invalidateQueries({ queryKey: departmentsQueryKeys.members(ctx) }),
    runtime.client.invalidateQueries({ queryKey: departmentsQueryKeys.unassigned(ctx) }),
    runtime.client.invalidateQueries({ queryKey: departmentsQueryKeys.candidates(ctx) }),
    runtime.client.invalidateQueries({ queryKey: departmentsQueryKeys.leaders(ctx) }),
  ]);
}

function rowActions(user: AdminUser): readonly TableRowAction[] {
  const isSelf = session.account.value?.user.id === user.id;
  return [
    {
      id: 'edit',
      label: t('common.edit'),
      onClick: () => openEdit(user),
    },
    {
      // AI modified: the personal password flow preserves the caller's session.
      id: 'change-own-password',
      visible: isSelf,
      label: t('nav.changePassword'),
      onClick: async () => {
        await router.push({ name: 'profile', query: { tab: 'security' } });
      },
    },
    {
      id: 'reset-password',
      visible: !isSelf,
      label: t('pages.system.users.actions.resetPassword'),
      confirm: {
        title: t('pages.system.users.confirm.resetTitle'),
        description: t('pages.system.users.confirm.resetDescription', {
          name: user.displayName,
        }),
        confirmLabel: t('pages.system.users.actions.resetPassword'),
      },
      onClick: async () => {
        const result = await resetUserPassword(user.id);
        await invalidateUsers();
        tempPasswordInfo.value = {
          username: user.username,
          password: result.temporaryPassword,
          mode: 'reset',
        };
        showPasswordAfterConfirmClose.value = true;
      },
    },
    {
      id: 'delete',
      label: t('pages.system.users.actions.delete'),
      variant: 'destructive',
      disabled: isSelf,
      confirm: {
        title: t('pages.system.users.confirm.deleteTitle'),
        description: t('pages.system.users.confirm.deleteDescription', {
          name: user.displayName,
        }),
        confirmLabel: t('pages.system.users.actions.delete'),
      },
      onClick: async () => {
        await deleteUser(user.id);
        await invalidateUsers();
        toast.success(t('pages.system.users.messages.deleted'));
      },
    },
  ];
}
</script>

<template>
  <PageContainer as="div">
    <div
      v-if="departmentsQuery.isError.value"
      role="alert"
      class="mb-2 flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
    >
      <span>{{ t('form.loadFailed') }}</span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        :disabled="departmentsQuery.isFetching.value"
        @click="departmentsQuery.refetch()"
      >
        {{ t('common.retry') }}
      </Button>
    </div>
    <DataTable
      ref="tableRef"
      fill-height
      class="min-w-0 rounded-xl bg-card text-[13px]"
      table-id="system-users"
      :label="t('pages.system.users.title')"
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
          <p class="shrink-0 text-sm font-semibold">{{ t('pages.system.users.title') }}</p>
          <TableImportDialog
            :columns="userColumns"
            :schema="userImportSchema"
            unique-key="username"
            :on-import="importUsers"
            @imported="invalidateUsers"
          />
          <Button size="sm" @click="openCreate">
            <Plus :size="15" aria-hidden="true" />
            {{ t('pages.system.users.actions.create') }}
          </Button>
        </div>
      </template>

      <template #cell-user="{ row }">
        <div class="min-w-0">
          <RouterLink
            :to="{ name: 'user-detail', params: { id: row.id } }"
            class="block truncate font-medium hover:underline"
            >{{ row.displayName }}</RouterLink
          >
          <p class="mt-0.5 truncate font-mono text-xs text-muted-foreground">{{ row.username }}</p>
        </div>
      </template>

      <template #cell-role="{ row }">
        <Badge :variant="row.isSuperAdmin ? 'default' : 'secondary'" class="gap-1">
          <Shield v-if="row.isSuperAdmin" :size="12" aria-hidden="true" />
          {{ row.roleName }}
        </Badge>
      </template>

      <template #cell-status="{ row }">
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            class="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium"
            :class="
              row.enabled
                ? 'bg-[#eef7f2] text-[#2b6e4e] dark:bg-emerald-500/15 dark:text-emerald-400'
                : 'bg-secondary text-muted-foreground'
            "
          >
            <span
              class="size-1.5 rounded-full"
              :class="row.enabled ? 'bg-[#3c9a6c] dark:bg-emerald-400' : 'bg-current opacity-60'"
              aria-hidden="true"
            />
            {{
              row.enabled
                ? t('pages.system.users.statusEnabled')
                : t('pages.system.users.statusDisabled')
            }}
          </span>
          <Badge v-if="row.mustChangePassword" variant="outline" class="text-[11px]">
            {{ t('pages.system.users.mustChangePassword') }}
          </Badge>
        </div>
      </template>

      <template #cell-updatedAt="{ row }">
        <span class="text-xs text-muted-foreground">{{ formatDateTime(row.updatedAt) }}</span>
      </template>

      <template #cell-actions="{ row }">
        <TableRowActions
          :actions="rowActions(row)"
          :row-label="row.displayName"
          @confirm-closed="openResetPassword"
        />
      </template>
    </DataTable>

    <UserEditDrawer
      v-model:open="drawerOpen"
      :drawer-context="drawerContext"
      :role-options="roleOptions"
      :department-tree-options="departmentTreeOptions"
      :default-role-id="
        rolesQuery.data.value?.pages[0]?.records.find((role) => !role.isSystem)?.id ?? ''
      "
      :invalidate-users="invalidateUsers"
      @created="tempPasswordInfo = { ...$event, mode: 'create' }"
      @saved="showPasswordAfterDrawerClose = $event"
      @closed="openCreatedPassword"
    />
    <UserTempPasswordDialog
      v-model:open="tempPasswordDialogOpen"
      :temp-password-info="tempPasswordInfo"
    />
  </PageContainer>
</template>
