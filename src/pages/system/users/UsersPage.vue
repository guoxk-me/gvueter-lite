<script setup lang="ts">
import { PageContainer } from '@/components/layout';
import { formatDateTime } from '@/utils';
import { userRequestKey, type UserDraft } from '@/features/ai/user-workspace';
import { computed, inject, watch, shallowRef } from 'vue';
import { useInfiniteQuery } from '@tanstack/vue-query';
import { useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import { Plus, Shield } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DataTable,
  TableRowActions,
  type DataTableColumn,
  type TableQuery,
  type TableRequest,
  type TableUrlSyncAdapter,
  type TableSyncState,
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
import { useQueryRuntime } from '@/query/runtime';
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
  enabledOnly: boolean;
}

const { t, locale } = useAppI18n();
const router = useRouter();
const session = useSession();
const runtime = useQueryRuntime();

const drawerOpen = shallowRef(false);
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

usePageRefresh(() => rolesQuery.refetch());
useTabModal(tempPasswordDialogOpen);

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
        name: 'enabledOnly',
        label: t('pages.system.users.search.enabledOnly'),
        control: 'switch',
      },
    ] as const satisfies readonly FormField<UserSearch>[],
);

const searchDefaults: UserSearch = {
  keyword: '',
  roleId: null,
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
    copyable: true,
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
    exportValue: (row) => formatDateTime(row.updatedAt, locale.value),
  },
  {
    id: 'actions',
    title: t('pages.system.users.columns.actions'),
    width: 210,
    exportable: false,
  },
]);

const query = (request: TableRequest<UserSearch, undefined>): TableQuery<AdminUser> => ({
  queryKey: [
    ...usersQueryKeys.list(runtime.identity.value?.context ?? ''),
    request.search.keyword.trim(),
    request.search.roleId ?? '',
    request.search.enabledOnly,
    request.page,
    request.pageSize,
  ],
  queryFn: ({ signal }) =>
    listUsers(
      {
        keyword: request.search.keyword,
        roleId: request.search.roleId ?? undefined,
        enabledOnly: request.search.enabledOnly,
        page: request.page,
        pageSize: request.pageSize,
      },
      signal,
    ),
});

// AI modified: use the table's external state adapter to update both the submitted query and its form.
const requestFromAssistant = __AI_ENABLED__ ? inject(userRequestKey, null) : null;
const accountDraft = shallowRef<UserDraft>();
const externalState = shallowRef<TableSyncState<UserSearch> | null>(null);
const externalVersion = shallowRef(0);
const assistantFilters: TableUrlSyncAdapter<UserSearch> | undefined = requestFromAssistant
  ? {
      ready: { value: true },
      get initialState() {
        return externalState.value ?? {};
      },
      externalVersion,
      externalState,
      syncedSearchKeys: Object.keys(searchDefaults),
      // No user searches should be persisted to the URL.
      write() {},
    }
  : undefined;
if (requestFromAssistant)
  watch(
    [requestFromAssistant, isTabActive],
    ([request, active]) => {
      if (!request || !active) return;
      requestFromAssistant.value = undefined;
      if (request.kind === 'filter') {
        externalState.value = { search: request.search, page: 1 };
        externalVersion.value++;
      } else if (!drawerOpen.value && !tempPasswordDialogOpen.value) {
        accountDraft.value = request.draft;
        drawerContext.value = { mode: 'create' };
        drawerOpen.value = true;
      }
    },
    { flush: 'post', immediate: true },
  );
function openCreate() {
  accountDraft.value = undefined;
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

async function invalidateUsers() {
  const ctx = runtime.identity.value?.context ?? '';
  await runtime.client.invalidateQueries({ queryKey: usersQueryKeys.list(ctx) });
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
    <DataTable
      fill-height
      class="min-w-0 rounded-xl bg-card text-[13px]"
      table-id="system-users"
      :label="t('pages.system.users.title')"
      :query="query"
      :columns="columns"
      :search-fields="searchFields"
      :url-sync="assistantFilters"
      :search-defaults="searchDefaults"
      search-summary
      :page-size="20"
      :page-size-options="[10, 20, 50]"
    >
      <template #toolbar>
        <div class="flex min-w-0 flex-1 items-center justify-between gap-3 max-md:basis-full">
          <p class="shrink-0 text-sm font-semibold">{{ t('pages.system.users.title') }}</p>
          <Button size="sm" @click="openCreate">
            <Plus :size="15" aria-hidden="true" />
            {{ t('pages.system.users.actions.create') }}
          </Button>
        </div>
      </template>

      <template #cell-user="{ row }">
        <div class="min-w-0">
          <span class="block truncate font-medium">{{ row.displayName }}</span>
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
          <Badge
            variant="secondary"
            class="gap-1.5 rounded-md font-medium"
            :class="
              row.enabled
                ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                : 'text-muted-foreground'
            "
          >
            <span
              class="size-1.5 rounded-full"
              :class="row.enabled ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-current opacity-60'"
              aria-hidden="true"
            />
            {{
              row.enabled
                ? t('pages.system.users.statusEnabled')
                : t('pages.system.users.statusDisabled')
            }}
          </Badge>
          <Badge v-if="row.mustChangePassword" variant="outline" class="text-[11px]">
            {{ t('pages.system.users.mustChangePassword') }}
          </Badge>
        </div>
      </template>

      <template #cell-updatedAt="{ row }">
        <span class="text-xs text-muted-foreground">{{
          formatDateTime(row.updatedAt, locale)
        }}</span>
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
      :draft="accountDraft"
      :drawer-context="drawerContext"
      :role-options="roleOptions"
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
      @closed="tempPasswordInfo = null"
    />
  </PageContainer>
</template>
