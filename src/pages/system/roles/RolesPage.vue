<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import { Plus, Shield } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { dataScopes, dataScopeSchema, type DataScope } from '@/types/data-scope';
import { listDepartmentTree, toDepartmentTreeOptions } from '@/api/departments';
import { Badge } from '@/components/ui/badge';
import {
  DataTable,
  TableRowActions,
  type DataTableColumn,
  type DataTableHandle,
  type TableQuery,
  type TableRequest,
  type TableRowAction,
} from '@/components/table';
import { FormDrawer, type EditorContext, type FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { useQueryRuntime } from '@/query/runtime';
import {
  createRole,
  deleteRole,
  getRole,
  listPermissionCatalog,
  listRoles,
  updateRole,
  type RoleRecord,
} from '@/api/roles';

interface RoleSearch {
  keyword: string;
}

interface RoleFormValues {
  dataScope: DataScope;
  customDeptIds: string[];
  code: string;
  name: string;
  description: string;
  permissions: string[];
}

const { t } = useAppI18n();
const runtime = useQueryRuntime();
const tableRef = useTemplateRef<DataTableHandle<RoleRecord>>('tableRef');

const drawerOpen = shallowRef(false);
const drawerContext = shallowRef<EditorContext>({ mode: 'create' });

const catalogQuery = useQuery({
  queryKey: computed(() => [runtime.identity.value?.context ?? '', 'permission-catalog']),
  queryFn: ({ signal }) => listPermissionCatalog(signal),
});

const departmentTree = useQuery({
  queryKey: computed(() => [runtime.identity.value?.context, 'role-departments']),
  enabled: drawerOpen,
  queryFn: ({ signal }) => listDepartmentTree({ includeDisabled: true }, signal),
});
const permissionOptions = computed(() =>
  (catalogQuery.data.value ?? []).map((item) => ({
    label: `${item.group} · ${item.label}`,
    value: item.key,
    description: item.key,
  })),
);

const permissionLabelByKey = computed(() => {
  const map = new Map<string, string>();
  for (const item of catalogQuery.data.value ?? []) {
    map.set(item.key, item.label);
  }
  return map;
});

const searchFields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.system.roles.search.keyword'),
        control: 'input',
        props: { placeholder: t('pages.system.roles.search.keywordPlaceholder') },
      },
    ] as const satisfies readonly FormField<RoleSearch>[],
);

const searchDefaults: RoleSearch = {
  keyword: '',
};

const columns = computed<readonly DataTableColumn<RoleRecord>[]>(() => [
  {
    id: 'name',
    title: t('pages.system.roles.columns.name'),
    field: 'name',
    minWidth: 190,
    exportValue: (row) => `${row.name} (${row.code})`,
  },
  {
    id: 'dataScope',
    title: t('scope.title'),
    exportValue: (row) => t('scope.' + (row.dataScope ?? 'all')),
  },
  {
    id: 'description',
    title: t('pages.system.roles.columns.description'),
    field: 'description',
    minWidth: 220,
    emptyText: '—',
  },
  {
    id: 'permissions',
    title: t('pages.system.roles.columns.permissions'),
    minWidth: 240,
    exportValue: (row) =>
      row.isSystem
        ? t('pages.system.roles.allPermissions')
        : row.permissions.map((p) => `${p.action}:${p.subject}`).join(', '),
  },
  {
    id: 'updatedAt',
    title: t('pages.system.roles.columns.updatedAt'),
    field: 'updatedAt',
    width: 165,
    exportValue: (row) => formatDateTime(row.updatedAt),
  },
  {
    id: 'actions',
    title: t('pages.system.roles.columns.actions'),
    width: 150,
    fixed: 'right',
    exportable: false,
  },
]);

const query = (request: TableRequest<RoleSearch, undefined>): TableQuery<RoleRecord> => ({
  queryKey: [
    runtime.identity.value?.context ?? '',
    'system-roles',
    request.search.keyword.trim(),
    request.page,
    request.pageSize,
  ],
  queryFn: async ({ signal }) => {
    const result = await listRoles(
      {
        keyword: request.search.keyword,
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
        name: 'code',
        label: t('pages.system.roles.form.code'),
        control: 'input',
        disabled: () => isEditMode.value,
        submitWhenDisabled: true,
        description: t('pages.system.roles.form.codeHint'),
        rule: z
          .string()
          .trim()
          .regex(/^[a-z][a-z0-9_-]{1,63}$/, t('pages.system.roles.form.codeRule')),
        props: {
          placeholder: t('pages.system.roles.form.codePlaceholder'),
        },
      },
      {
        name: 'name',
        label: t('pages.system.roles.form.name'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.roles.form.nameRequired'))
          .max(64, t('pages.system.roles.form.nameMax')),
        props: {
          placeholder: t('pages.system.roles.form.namePlaceholder'),
        },
      },
      {
        name: 'description',
        label: t('pages.system.roles.form.description'),
        control: 'textarea',
        props: {
          placeholder: t('pages.system.roles.form.descriptionPlaceholder'),
          rows: 3,
        },
      },
      {
        name: 'dataScope',
        label: t('scope.title'),
        description: t('scope.hint'),
        control: 'select',
        // AI modified: each role must retain one of the five data scopes.
        rule: dataScopeSchema,
        props: {
          clearable: false,
          options: dataScopes.map((value) => ({ value, label: t('scope.' + value) })),
        },
      },
      {
        name: 'customDeptIds',
        label: t('scope.departments'),
        control: 'tree-select',
        hidden: (values) => values.dataScope !== 'custom',
        rule: z.array(z.string()).min(1, t('scope.required')),
        props: { nodes: toDepartmentTreeOptions(departmentTree.data.value ?? []), multiple: true },
      },
      {
        name: 'permissions',
        label: t('pages.system.roles.form.permissions'),
        control: 'checkbox-group',
        description: t('pages.system.roles.form.permissionsHint'),
        props: {
          options: permissionOptions.value,
          orientation: 'vertical',
          showSelectAll: true,
        },
      },
    ] as const satisfies readonly FormField<RoleFormValues>[],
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

function openEdit(role: RoleRecord) {
  drawerContext.value = { mode: 'edit', id: role.id };
  drawerOpen.value = true;
}

async function loadRoleForm(context: EditorContext): Promise<RoleFormValues> {
  if (context.mode === 'create') {
    return {
      dataScope: 'all',
      customDeptIds: [],
      code: '',
      name: '',
      description: '',
      permissions: [],
    };
  }
  const role = await getRole(String(context.id));
  return {
    dataScope: role.dataScope ?? 'all',
    customDeptIds: role.customDeptIds ?? [],
    code: role.code,
    name: role.name,
    description: role.description,
    permissions: role.permissions.map((p) => `${p.action}:${p.subject}`),
  };
}

async function submitRoleForm(
  values: Omit<RoleFormValues, 'customDeptIds'> & { customDeptIds?: string[] },
  context: EditorContext,
) {
  if (context.mode === 'create') {
    const created = await createRole({
      dataScope: values.dataScope,
      customDeptIds: values.dataScope === 'custom' ? values.customDeptIds : [],
      code: values.code.trim(),
      name: values.name.trim(),
      description: values.description.trim(),
      permissions: values.permissions,
    });
    await invalidateRoles();
    toast.success(t('pages.system.roles.messages.created'));
    return created;
  }
  const updated = await updateRole(String(context.id), {
    dataScope: values.dataScope,
    customDeptIds: values.dataScope === 'custom' ? values.customDeptIds : [],
    name: values.name.trim(),
    description: values.description.trim(),
    permissions: values.permissions,
  });
  await invalidateRoles();
  toast.success(t('pages.system.roles.messages.updated'));
  return updated;
}

async function invalidateRoles() {
  const ctx = runtime.identity.value?.context ?? '';
  await runtime.client.invalidateQueries({ queryKey: [ctx, 'system-roles'] });
  await runtime.client.invalidateQueries({ queryKey: [ctx, 'system-roles-options'] });
  await tableRef.value?.refresh();
}

function rowActions(role: RoleRecord): readonly TableRowAction[] {
  return [
    {
      id: 'edit',
      label: t('common.edit'),
      disabled: role.isSystem,
      onClick: () => openEdit(role),
    },
    {
      id: 'delete',
      label: t('pages.system.roles.actions.delete'),
      variant: 'destructive',
      disabled: role.isSystem,
      confirm: {
        title: t('pages.system.roles.confirm.deleteTitle'),
        description: t('pages.system.roles.confirm.deleteDescription', { name: role.name }),
        confirmLabel: t('pages.system.roles.actions.delete'),
      },
      onClick: async () => {
        await deleteRole(role.id);
        await invalidateRoles();
        toast.success(t('pages.system.roles.messages.deleted'));
      },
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
      table-id="system-roles"
      :label="t('pages.system.roles.title')"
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
          <p class="shrink-0 text-sm font-semibold">{{ t('pages.system.roles.title') }}</p>
          <Button size="sm" @click="openCreate">
            <Plus :size="15" aria-hidden="true" />
            {{ t('pages.system.roles.actions.create') }}
          </Button>
        </div>
      </template>

      <template #cell-dataScope="{ row }"
        ><Badge variant="secondary"
          >{{ t('scope.' + (row.dataScope ?? 'all'))
          }}{{
            row.dataScope === 'custom' ? ' (' + (row.customDeptIds?.length ?? 0) + ')' : ''
          }}</Badge
        ></template
      >
      <template #cell-name="{ row }">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="truncate font-medium text-foreground">{{ row.name }}</span>
            <Badge v-if="row.isSystem" variant="secondary" class="gap-1 text-[11px]">
              <Shield :size="11" aria-hidden="true" />
              {{ t('pages.system.roles.systemBadge') }}
            </Badge>
          </div>
          <p class="mt-0.5 truncate font-mono text-xs text-muted-foreground">{{ row.code }}</p>
        </div>
      </template>

      <template #cell-permissions="{ row }">
        <div class="flex flex-wrap gap-1">
          <Badge v-if="row.isSystem" variant="default">
            {{ t('pages.system.roles.allPermissions') }}
          </Badge>
          <template v-else-if="row.permissions.length">
            <Badge
              v-for="grant in row.permissions"
              :key="`${grant.action}:${grant.subject}`"
              variant="outline"
              class="text-[11px]"
            >
              {{
                permissionLabelByKey.get(`${grant.action}:${grant.subject}`) ??
                `${grant.action}:${grant.subject}`
              }}
            </Badge>
          </template>
          <span v-else class="text-xs text-muted-foreground">
            {{ t('pages.system.roles.noPermissions') }}
          </span>
        </div>
      </template>

      <template #cell-updatedAt="{ row }">
        <span class="text-xs text-muted-foreground">{{ formatDateTime(row.updatedAt) }}</span>
      </template>

      <template #cell-actions="{ row }">
        <TableRowActions :actions="rowActions(row)" :row-label="row.name" />
      </template>
    </DataTable>

    <FormDrawer
      v-model:open="drawerOpen"
      :context="drawerContext"
      :title="
        isEditMode
          ? t('pages.system.roles.drawer.editTitle')
          : t('pages.system.roles.drawer.createTitle')
      "
      :description="
        isEditMode
          ? t('pages.system.roles.drawer.editDescription')
          : t('pages.system.roles.drawer.createDescription')
      "
      :fields="formFields"
      :load="loadRoleForm"
      :submit="submitRoleForm"
    />
  </div>
</template>
