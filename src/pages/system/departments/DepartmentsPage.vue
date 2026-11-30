<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Network,
  Pencil,
  Plus,
  Search,
  Trash2,
} from '@lucide/vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DataTable,
  type DataTableColumn,
  type DataTableHandle,
  type TableQuery,
  type TableRequest,
} from '@/components/table';
import { FormDrawer, type EditorContext, type FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { useQueryRuntime } from '@/query/runtime';
import type { AdminUser } from '@/api/users';
import {
  collectSubtreeIds,
  createDepartment,
  deleteDepartment,
  listDepartmentMembers,
  listDepartmentTree,
  toDepartmentTreeOptions,
  updateDepartment,
  type DepartmentTreeNode,
} from '@/api/departments';

interface MemberSearch {
  keyword: string;
}

interface DepartmentFormValues {
  parentId: string | null;
  code: string;
  name: string;
  leaderName: string;
  sortOrder: number | null;
  enabled: boolean;
  description: string;
}

interface FlattenedDepartmentRow {
  readonly node: DepartmentTreeNode;
  readonly depth: number;
  readonly hasChildren: boolean;
}

const { t } = useAppI18n();
const session = useSession();
const runtime = useQueryRuntime();
const queryClient = useQueryClient();
const membersTableRef = useTemplateRef<DataTableHandle<AdminUser>>('membersTableRef');

const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const canManageDepartments = computed(() => session.ability.value.can('manage', 'Department'));

const treeKeyword = shallowRef('');
const selectedDepartmentId = shallowRef<string | null>(null);
const collapsedIds = shallowRef<ReadonlySet<string>>(new Set());

const drawerOpen = shallowRef(false);
const drawerContext = shallowRef<EditorContext>({ mode: 'create' });
const editingDepartment = shallowRef<DepartmentTreeNode | null>(null);
const presetParentId = shallowRef<string | null>(null);
const pendingDeleteDept = shallowRef<DepartmentTreeNode | null>(null);
const isDeleting = shallowRef(false);

const treeQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'departments-tree', 'all']),
  queryFn: ({ signal }) => listDepartmentTree({ includeDisabled: true }, signal),
  enabled: computed(() => Boolean(authContextKey.value)),
});

const departmentMap = computed(() => {
  const map = new Map<string, DepartmentTreeNode>();
  const walk = (nodes: readonly DepartmentTreeNode[]) => {
    for (const node of nodes) {
      map.set(node.id, node);
      walk(node.children);
    }
  };
  walk(treeQuery.data.value ?? []);
  return map;
});

const selectedDepartment = computed(() =>
  selectedDepartmentId.value ? (departmentMap.value.get(selectedDepartmentId.value) ?? null) : null,
);

const flattenedRows = computed<readonly FlattenedDepartmentRow[]>(() => {
  const keyword = treeKeyword.value.trim().toLowerCase();
  const rows: FlattenedDepartmentRow[] = [];

  const matchesSelfOrDescendant = (node: DepartmentTreeNode): boolean => {
    if (!keyword) return true;
    if (
      node.name.toLowerCase().includes(keyword) ||
      node.code.toLowerCase().includes(keyword) ||
      node.leaderName.toLowerCase().includes(keyword)
    ) {
      return true;
    }
    return node.children.some(matchesSelfOrDescendant);
  };

  const walk = (nodes: readonly DepartmentTreeNode[], depth: number) => {
    for (const node of nodes) {
      if (!matchesSelfOrDescendant(node)) continue;
      const hasChildren = node.children.length > 0;
      rows.push({ node, depth, hasChildren });
      if (hasChildren && (keyword || !collapsedIds.value.has(node.id))) {
        walk(node.children, depth + 1);
      }
    }
  };

  walk(treeQuery.data.value ?? [], 0);
  return rows;
});

function toggleExpand(id: string) {
  const next = new Set(collapsedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  collapsedIds.value = next;
}

const disabledParentIds = computed<ReadonlySet<string>>(() => {
  if (drawerContext.value.mode !== 'edit' || !editingDepartment.value) {
    return new Set();
  }
  return collectSubtreeIds(editingDepartment.value);
});

const parentTreeOptions = computed(() =>
  toDepartmentTreeOptions(treeQuery.data.value ?? [], disabledParentIds.value),
);

const isEditMode = computed(() => drawerContext.value.mode === 'edit');

const formFields = computed(
  () =>
    [
      {
        name: 'parentId',
        label: t('pages.system.departments.form.parent'),
        control: 'tree-select',
        props: {
          nodes: parentTreeOptions.value,
          nullable: true,
          placeholder: t('pages.system.departments.form.parentPlaceholder'),
        },
      },
      {
        name: 'code',
        label: t('pages.system.departments.form.code'),
        control: 'input',
        disabled: () => isEditMode.value,
        submitWhenDisabled: true,
        rule: z
          .string()
          .trim()
          .regex(/^[a-z][a-z0-9_-]{1,63}$/, t('pages.system.departments.form.codeRule')),
        props: {
          placeholder: t('pages.system.departments.form.codePlaceholder'),
        },
      },
      {
        name: 'name',
        label: t('pages.system.departments.form.name'),
        control: 'input',
        rule: z
          .string()
          .trim()
          .min(1, t('pages.system.departments.form.nameRequired'))
          .max(64, t('pages.system.departments.form.nameMax')),
        props: {
          placeholder: t('pages.system.departments.form.namePlaceholder'),
        },
      },
      {
        name: 'leaderName',
        label: t('pages.system.departments.form.leader'),
        control: 'input',
        props: {
          placeholder: t('pages.system.departments.form.leaderPlaceholder'),
        },
      },
      {
        name: 'sortOrder',
        label: t('pages.system.departments.form.sortOrder'),
        control: 'number',
      },
      {
        name: 'enabled',
        label: t('pages.system.departments.form.enabled'),
        control: 'switch',
      },
      {
        name: 'description',
        label: t('pages.system.departments.form.description'),
        control: 'textarea',
        props: {
          rows: 3,
          placeholder: t('pages.system.departments.form.descriptionPlaceholder'),
        },
      },
    ] as const satisfies readonly FormField<DepartmentFormValues>[],
);

async function loadDepartmentForm(): Promise<DepartmentFormValues> {
  if (drawerContext.value.mode === 'edit' && editingDepartment.value) {
    const current = editingDepartment.value;
    return {
      parentId: current.parentId,
      code: current.code,
      name: current.name,
      leaderName: current.leaderName,
      sortOrder: current.sortOrder,
      enabled: current.enabled,
      description: current.description,
    };
  }
  return {
    parentId: presetParentId.value,
    code: '',
    name: '',
    leaderName: '',
    sortOrder: 10,
    enabled: true,
    description: '',
  };
}

function openCreate(parentId: string | null = null) {
  editingDepartment.value = null;
  presetParentId.value = parentId;
  drawerContext.value = { mode: 'create' };
  drawerOpen.value = true;
}

function openEdit(node: DepartmentTreeNode) {
  editingDepartment.value = node;
  presetParentId.value = null;
  drawerContext.value = { mode: 'edit', id: node.id };
  drawerOpen.value = true;
}

async function invalidateDepartments() {
  await queryClient.invalidateQueries({
    predicate: (entry) =>
      Array.isArray(entry.queryKey) && entry.queryKey.includes('departments-tree'),
  });
}

async function handleSubmit(values: DepartmentFormValues) {
  if (drawerContext.value.mode === 'edit' && editingDepartment.value) {
    await updateDepartment(editingDepartment.value.id, {
      parentId: values.parentId,
      name: values.name.trim(),
      leaderName: values.leaderName.trim(),
      sortOrder: values.sortOrder ?? 0,
      enabled: values.enabled,
      description: values.description.trim(),
    });
    toast.success(t('pages.system.departments.messages.updated'));
  } else {
    await createDepartment({
      parentId: values.parentId,
      code: values.code.trim(),
      name: values.name.trim(),
      leaderName: values.leaderName.trim(),
      sortOrder: values.sortOrder ?? 0,
      enabled: values.enabled,
      description: values.description.trim(),
    });
    toast.success(t('pages.system.departments.messages.created'));
  }
  await invalidateDepartments();
  await membersTableRef.value?.refresh();
}

async function confirmDeleteDepartment() {
  const target = pendingDeleteDept.value;
  if (!target || isDeleting.value) return;
  isDeleting.value = true;
  try {
    await deleteDepartment(target.id);
    toast.success(t('pages.system.departments.messages.deleted'));
    if (selectedDepartmentId.value === target.id) {
      selectedDepartmentId.value = null;
    }
    pendingDeleteDept.value = null;
    await invalidateDepartments();
    await membersTableRef.value?.refresh();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : t('pages.system.departments.messages.deleteFailed');
    toast.error(message);
  } finally {
    isDeleting.value = false;
  }
}

const searchFields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.system.departments.membersSearch.keyword'),
        control: 'input',
        props: { placeholder: t('pages.system.departments.membersSearch.keywordPlaceholder') },
      },
    ] as const satisfies readonly FormField<MemberSearch>[],
);

const searchDefaults: MemberSearch = { keyword: '' };

const columns = computed<readonly DataTableColumn<AdminUser>[]>(() => [
  {
    id: 'user',
    title: t('pages.system.users.columns.user'),
    field: 'displayName',
    minWidth: 180,
  },
  {
    id: 'department',
    title: t('pages.system.users.columns.department'),
    field: 'departmentName',
    width: 140,
    emptyText: '—',
  },
  {
    id: 'role',
    title: t('pages.system.users.columns.role'),
    field: 'roleName',
    width: 130,
  },
  {
    id: 'email',
    title: t('pages.system.users.columns.email'),
    field: 'email',
    minWidth: 180,
    emptyText: '—',
  },
  {
    id: 'status',
    title: t('pages.system.users.columns.status'),
    field: 'enabled',
    width: 100,
    exportValue: (row) =>
      row.enabled ? t('pages.system.users.statusEnabled') : t('pages.system.users.statusDisabled'),
  },
]);

const membersQuery = (request: TableRequest<MemberSearch, string>): TableQuery<AdminUser> => ({
  queryKey: [
    authContextKey.value,
    'department-members',
    request.context,
    request.search.keyword.trim(),
    request.page,
    request.pageSize,
  ],
  queryFn: ({ signal }) =>
    listDepartmentMembers(
      request.context,
      {
        keyword: request.search.keyword,
        page: request.page,
        pageSize: request.pageSize,
      },
      signal,
    ),
});
</script>

<template>
  <div class="mx-auto flex w-full min-h-0 min-w-0 max-w-[1440px] flex-1 flex-col gap-4 lg:flex-row">
    <!-- Left panel: Department Tree -->
    <section
      :aria-label="t('pages.system.departments.treeRegion')"
      class="flex w-full shrink-0 flex-col rounded-xl border border-border/60 bg-card lg:w-80"
    >
      <div class="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
        <div class="flex items-center gap-2">
          <Network class="size-4 text-muted-foreground" aria-hidden="true" />
          <h2 class="text-sm font-semibold text-foreground">
            {{ t('pages.system.departments.treeTitle') }}
          </h2>
        </div>
        <Button
          v-if="canManageDepartments"
          size="sm"
          variant="outline"
          class="h-7 gap-1 px-2 text-xs"
          @click="openCreate(null)"
        >
          <Plus class="size-3.5" aria-hidden="true" />
          <span>{{ t('pages.system.departments.actions.createRoot') }}</span>
        </Button>
      </div>

      <div class="space-y-2 border-b border-border/60 p-3">
        <div class="relative">
          <Search
            class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            :model-value="treeKeyword"
            :placeholder="t('pages.system.departments.treeSearchPlaceholder')"
            class="h-8 pl-8 text-xs"
            @update:model-value="treeKeyword = String($event)"
          />
        </div>
        <Button
          :variant="selectedDepartmentId === null ? 'secondary' : 'ghost'"
          size="sm"
          class="h-8 w-full justify-start gap-2 text-xs"
          @click="selectedDepartmentId = null"
        >
          <Building2 class="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span>{{ t('pages.system.departments.allDepartments') }}</span>
        </Button>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto p-2 [scrollbar-width:thin]">
        <div v-if="treeQuery.isPending.value" class="space-y-2 p-2">
          <Skeleton v-for="idx in 4" :key="idx" class="h-9 w-full rounded-lg" />
        </div>

        <p
          v-else-if="!flattenedRows.length"
          class="px-3 py-8 text-center text-xs text-muted-foreground"
        >
          {{ t('pages.system.departments.emptyTree') }}
        </p>

        <ul v-else class="space-y-1">
          <li
            v-for="{ node, depth, hasChildren } in flattenedRows"
            :key="node.id"
            class="group flex items-center gap-1 rounded-lg pr-1 transition-colors"
            :class="
              selectedDepartmentId === node.id
                ? 'bg-secondary text-foreground'
                : 'hover:bg-muted/60 text-foreground'
            "
            :style="{ paddingLeft: `${depth * 14 + 4}px` }"
          >
            <Button
              v-if="hasChildren"
              variant="ghost"
              size="icon"
              class="size-6 shrink-0 text-muted-foreground"
              :aria-label="node.name"
              @click="toggleExpand(node.id)"
            >
              <component
                :is="collapsedIds.has(node.id) ? ChevronRight : ChevronDown"
                class="size-3.5"
                aria-hidden="true"
              />
            </Button>
            <span v-else class="size-6 shrink-0" aria-hidden="true" />

            <Button
              variant="ghost"
              size="sm"
              class="h-8 min-w-0 flex-1 justify-start gap-2 px-1.5 text-left font-normal hover:bg-transparent"
              @click="selectedDepartmentId = node.id"
            >
              <span class="truncate text-xs font-medium">{{ node.name }}</span>
              <Badge v-if="!node.enabled" variant="outline" class="h-4 px-1 text-[10px]">
                {{ t('pages.system.departments.statusDisabled') }}
              </Badge>
              <span class="ml-auto shrink-0 font-mono text-[11px] text-muted-foreground">
                {{ node.userCount }}
              </span>
            </Button>

            <div
              v-if="canManageDepartments"
              class="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
            >
              <Button
                variant="ghost"
                size="icon"
                class="size-6 text-muted-foreground hover:text-foreground"
                :aria-label="
                  t('pages.system.departments.actions.addChildLabel', { name: node.name })
                "
                @click="openCreate(node.id)"
              >
                <Plus class="size-3" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                class="size-6 text-muted-foreground hover:text-foreground"
                :aria-label="t('pages.system.departments.actions.editLabel', { name: node.name })"
                @click="openEdit(node)"
              >
                <Pencil class="size-3" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                class="size-6 text-muted-foreground hover:text-destructive"
                :aria-label="t('pages.system.departments.actions.deleteLabel', { name: node.name })"
                @click="pendingDeleteDept = node"
              >
                <Trash2 class="size-3" aria-hidden="true" />
              </Button>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <!-- Right panel: Selected Department Summary & Members Table -->
    <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <div
        v-if="selectedDepartment"
        class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card px-4 py-3"
      >
        <div class="min-w-0 space-y-0.5">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-sm font-semibold text-foreground">{{ selectedDepartment.name }}</h3>
            <Badge variant="outline" class="font-mono text-[11px]">
              {{ selectedDepartment.code }}
            </Badge>
            <Badge :variant="selectedDepartment.enabled ? 'secondary' : 'destructive'">
              {{
                selectedDepartment.enabled
                  ? t('pages.system.departments.statusEnabled')
                  : t('pages.system.departments.statusDisabled')
              }}
            </Badge>
          </div>
          <p class="text-xs text-muted-foreground">
            <span v-if="selectedDepartment.leaderName">
              {{
                t('pages.system.departments.leaderLabel', { name: selectedDepartment.leaderName })
              }}
            </span>
            <span v-if="selectedDepartment.leaderName && selectedDepartment.description"> · </span>
            <span v-if="selectedDepartment.description">{{ selectedDepartment.description }}</span>
          </p>
        </div>
        <div v-if="canManageDepartments" class="flex shrink-0 items-center gap-2">
          <Button size="sm" variant="outline" @click="openCreate(selectedDepartment.id)">
            <Plus class="size-3.5" aria-hidden="true" />
            <span>{{ t('pages.system.departments.actions.createChild') }}</span>
          </Button>
          <Button size="sm" variant="outline" @click="openEdit(selectedDepartment)">
            <Pencil class="size-3.5" aria-hidden="true" />
            <span>{{ t('common.edit') }}</span>
          </Button>
        </div>
      </div>

      <DataTable
        ref="membersTableRef"
        fill-height
        class="min-w-0 rounded-xl bg-card text-[13px]"
        table-id="system-department-members"
        :label="t('pages.system.departments.membersTitle')"
        :query="membersQuery"
        :query-context="selectedDepartmentId ?? 'all'"
        :columns="columns"
        :search-fields="searchFields"
        :search-defaults="searchDefaults"
        search-summary
        :page-size="20"
        :page-size-options="[10, 20, 50]"
      >
        <template #toolbar>
          <div class="flex min-w-0 flex-1 items-center justify-between gap-3 max-md:basis-full">
            <p class="shrink-0 text-sm font-semibold">
              {{
                selectedDepartment
                  ? t('pages.system.departments.membersOf', { name: selectedDepartment.name })
                  : t('pages.system.departments.allMembersTitle')
              }}
            </p>
          </div>
        </template>

        <template #cell-user="{ row }">
          <div class="min-w-0">
            <p class="truncate font-medium text-foreground">{{ row.displayName }}</p>
            <p class="mt-0.5 truncate font-mono text-xs text-muted-foreground">
              {{ row.username }}
            </p>
          </div>
        </template>

        <template #cell-role="{ row }">
          <Badge :variant="row.isSuperAdmin ? 'default' : 'secondary'">{{ row.roleName }}</Badge>
        </template>

        <template #cell-status="{ row }">
          <Badge :variant="row.enabled ? 'secondary' : 'outline'">
            {{
              row.enabled
                ? t('pages.system.users.statusEnabled')
                : t('pages.system.users.statusDisabled')
            }}
          </Badge>
        </template>
      </DataTable>
    </div>

    <FormDrawer
      v-model:open="drawerOpen"
      :context="drawerContext"
      :title="
        isEditMode
          ? t('pages.system.departments.drawer.editTitle')
          : t('pages.system.departments.drawer.createTitle')
      "
      :description="t('pages.system.departments.drawer.description')"
      :fields="formFields"
      :load="loadDepartmentForm"
      :submit="handleSubmit"
    />

    <AlertDialog
      :open="Boolean(pendingDeleteDept)"
      @update:open="(open) => !open && (pendingDeleteDept = null)"
    >
      <AlertDialogContent v-if="pendingDeleteDept">
        <AlertDialogHeader>
          <AlertDialogTitle>{{
            t('pages.system.departments.confirm.deleteTitle')
          }}</AlertDialogTitle>
          <AlertDialogDescription>
            {{
              t('pages.system.departments.confirm.deleteDescription', {
                name: pendingDeleteDept.name,
              })
            }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="isDeleting">{{ t('common.cancel') }}</AlertDialogCancel>
          <Button variant="destructive" :disabled="isDeleting" @click="confirmDeleteDepartment">
            {{ t('common.delete') }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
