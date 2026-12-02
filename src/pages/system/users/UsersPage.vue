<script setup lang="ts">
import { importUsers, userColumns, userImportSchema } from '@/api/imports';
import { computed, shallowRef, useTemplateRef } from 'vue';
import { useInfiniteQuery, useQuery } from '@tanstack/vue-query';
import { z } from 'zod';
import { useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import { Check, Copy, Plus, Shield } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  FormDrawer,
  type EditorContext,
  type FormField,
  type SelectPaginatedOptionsSource,
} from '@/components/form';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { usePageRefresh, useTabActive, useTabModal } from '@/composables/use-tab-lifecycle';
import { useQueryRuntime } from '@/query/runtime';
import { listDepartmentTree, toDepartmentTreeOptions } from '@/api/departments';
import { getRole, listRoles, type RoleListResult, type RoleRecord } from '@/api/roles';
import {
  createUser,
  deleteUser,
  getUser,
  listUsers,
  resetUserPassword,
  updateUser,
  type AdminUser,
} from '@/api/users';

interface UserSearch {
  keyword: string;
  roleId: string | null;
  departmentId: string | null;
  enabledOnly: boolean;
}

interface UserFormValues {
  username: string;
  displayName: string;
  email: string;
  roleId: string;
  departmentId: string | null;
  enabled: boolean;
}

const { t } = useAppI18n();
const router = useRouter();
const session = useSession();
const runtime = useQueryRuntime();
const tableRef = useTemplateRef<DataTableHandle<AdminUser>>('tableRef');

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
const copied = shallowRef(false);

// AI modified: both role pickers search the full directory and share its first page.
function roleDirectory(keyword: string) {
  return {
    queryKey: [runtime.identity.value?.context ?? '', 'system-roles-options', keyword],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }: { pageParam: number; signal?: AbortSignal }) =>
      listRoles({ keyword, page: pageParam, pageSize: 20 }, signal),
    getNextPageParam: (last: RoleListResult, pages: readonly RoleListResult[]) =>
      last.records.length && pages.length * 20 < last.total ? pages.length + 1 : undefined,
  };
}
const isTabActive = useTabActive();
const rolesQuery = useInfiniteQuery(
  computed(() => ({ ...roleDirectory(''), enabled: isTabActive.value })),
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
    queryKey: [runtime.identity.value?.context ?? '', 'system-roles-options', 'selected', ...ids],
    queryFn: ({ signal }) => Promise.all(ids.map((id) => getRole(id, signal))),
  }),
};

const departmentsQuery = useQuery({
  enabled: isTabActive,
  queryKey: computed(() => [runtime.identity.value?.context ?? '', 'departments-tree', 'enabled']),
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
    runtime.identity.value?.context ?? '',
    'system-users',
    request.search.keyword.trim(),
    request.search.roleId ?? '',
    request.search.departmentId ?? '',
    request.search.enabledOnly,
    request.page,
    request.pageSize,
  ],
  queryFn: async ({ signal }) => {
    const result = await listUsers(
      {
        keyword: request.search.keyword,
        roleId: request.search.roleId ?? undefined,
        departmentId: request.search.departmentId ?? undefined,
        enabledOnly: request.search.enabledOnly,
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

const isEditMode = computed(() => drawerContext.value.mode === 'edit');

const formFields = computed(
  () =>
    [
      {
        name: 'username',
        label: t('pages.system.users.form.username'),
        control: 'input',
        disabled: () => isEditMode.value,
        submitWhenDisabled: true,
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.users.form.usernameRequired'))
          .max(64, t('pages.system.users.form.usernameMax')),
        props: {
          placeholder: t('pages.system.users.form.usernamePlaceholder'),
        },
      },
      {
        name: 'displayName',
        label: t('pages.system.users.form.displayName'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.users.form.displayNameRequired'))
          .max(64, t('pages.system.users.form.displayNameMax')),
        props: {
          placeholder: t('pages.system.users.form.displayNamePlaceholder'),
        },
      },
      {
        name: 'email',
        label: t('pages.system.users.form.email'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .refine(
            (value) => value === '' || z.email().safeParse(value).success,
            t('pages.system.users.form.emailInvalid'),
          ),
        props: {
          placeholder: t('pages.system.users.form.emailPlaceholder'),
          type: 'email',
        },
      },
      {
        name: 'roleId',
        label: t('pages.system.users.form.role'),
        control: 'select',
        rule: z.string().min(1, t('pages.system.users.form.roleRequired')),
        props: {
          optionsSource: roleOptions,
          placeholder: t('pages.system.users.form.rolePlaceholder'),
        },
      },
      {
        name: 'departmentId',
        label: t('pages.system.users.form.department'),
        control: 'tree-select',
        props: {
          nodes: departmentTreeOptions.value,
          placeholder: t('pages.system.users.form.departmentPlaceholder'),
          nullable: true,
        },
      },
      {
        name: 'enabled',
        label: t('pages.system.users.form.enabled'),
        control: 'switch',
      },
    ] as const satisfies readonly FormField<UserFormValues>[],
);

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function openCreate() {
  drawerContext.value = { mode: 'create' };
  drawerOpen.value = true;
}

function openEdit(user: AdminUser) {
  drawerContext.value = { mode: 'edit', id: user.id };
  drawerOpen.value = true;
}

async function loadUserForm(context: EditorContext): Promise<UserFormValues> {
  if (context.mode === 'create') {
    // AI modified: elevated roles always require an explicit selection.
    const defaultRoleId =
      rolesQuery.data.value?.pages[0]?.records.find((role) => !role.isSystem)?.id ?? '';
    return {
      username: '',
      displayName: '',
      email: '',
      roleId: defaultRoleId,
      departmentId: null,
      enabled: true,
    };
  }
  const user = await getUser(String(context.id));
  return {
    username: user.username,
    displayName: user.displayName,
    email: user.email ?? '',
    roleId: user.roleId,
    departmentId: user.departmentId,
    enabled: user.enabled,
  };
}

async function submitUserForm(values: UserFormValues, context: EditorContext) {
  if (context.mode === 'create') {
    const created = await createUser({
      username: values.username.trim(),
      displayName: values.displayName.trim(),
      email: values.email.trim() || null,
      roleId: values.roleId,
      departmentId: values.departmentId,
      enabled: values.enabled,
    });
    await invalidateUsers();
    toast.success(t('pages.system.users.messages.created'));
    tempPasswordInfo.value = {
      username: created.user.username,
      password: created.temporaryPassword,
      mode: 'create',
    };
    copied.value = false;
    return created.user;
  }
  const updated = await updateUser(String(context.id), {
    displayName: values.displayName.trim(),
    email: values.email.trim() || null,
    roleId: values.roleId,
    departmentId: values.departmentId,
    enabled: values.enabled,
  });
  await invalidateUsers();
  toast.success(t('pages.system.users.messages.updated'));
  return updated;
}

function openCreatedPassword() {
  if (!showPasswordAfterDrawerClose.value) return;
  showPasswordAfterDrawerClose.value = false;
  tempPasswordDialogOpen.value = true;
}

async function invalidateUsers() {
  const ctx = runtime.identity.value?.context ?? '';
  await runtime.client.invalidateQueries({ queryKey: [ctx, 'system-users'] });
  await tableRef.value?.refresh();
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
        copied.value = false;
        tempPasswordDialogOpen.value = true;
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

async function copyTemporaryPassword() {
  if (!tempPasswordInfo.value) return;
  try {
    await navigator.clipboard.writeText(tempPasswordInfo.value.password);
    copied.value = true;
    toast.success(t('pages.system.users.tempPassword.copied'));
  } catch {
    toast.error(t('pages.system.users.tempPassword.copyFailed'));
  }
}
</script>

<template>
  <div class="mx-auto flex w-full min-h-0 min-w-0 max-w-[1440px] flex-1 flex-col gap-4">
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
          <p class="truncate font-medium text-foreground">{{ row.displayName }}</p>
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
        <TableRowActions :actions="rowActions(row)" :row-label="row.displayName" />
      </template>
    </DataTable>

    <FormDrawer
      v-model:open="drawerOpen"
      :context="drawerContext"
      :title="
        isEditMode
          ? t('pages.system.users.drawer.editTitle')
          : t('pages.system.users.drawer.createTitle')
      "
      :description="
        isEditMode
          ? t('pages.system.users.drawer.editDescription')
          : t('pages.system.users.drawer.createDescription')
      "
      :fields="formFields"
      :load="loadUserForm"
      :submit="submitUserForm"
      @saved="({ context }) => (showPasswordAfterDrawerClose = context.mode === 'create')"
      @closed="openCreatedPassword"
    />

    <Dialog v-model:open="tempPasswordDialogOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {{
              tempPasswordInfo?.mode === 'reset'
                ? t('pages.system.users.tempPassword.resetTitle')
                : t('pages.system.users.tempPassword.createTitle')
            }}
          </DialogTitle>
          <DialogDescription>
            {{
              t('pages.system.users.tempPassword.description', {
                username: tempPasswordInfo?.username ?? '',
              })
            }}
          </DialogDescription>
        </DialogHeader>
        <div
          class="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3.5 py-2.5"
        >
          <code class="select-all font-mono text-sm font-semibold tracking-wide text-foreground">{{
            tempPasswordInfo?.password
          }}</code>
          <Button variant="outline" size="sm" @click="copyTemporaryPassword">
            <Check v-if="copied" :size="14" aria-hidden="true" />
            <Copy v-else :size="14" aria-hidden="true" />
            {{
              copied
                ? t('pages.system.users.tempPassword.copiedShort')
                : t('pages.system.users.tempPassword.copy')
            }}
          </Button>
        </div>
        <DialogFooter>
          <Button @click="tempPasswordDialogOpen = false">{{ t('common.done') }}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
