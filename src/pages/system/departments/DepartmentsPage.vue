<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FolderInput,
  LoaderCircle,
  Network,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  UserX,
} from '@lucide/vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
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
  TableRowActions,
  type DataTableColumn,
  type DataTableHandle,
  type TableBatchAction,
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
import { useQueryRuntime } from '@/query/runtime';
import type { AdminUser, UserListResult } from '@/api/users';
import {
  collectSubtreeIds,
  createDepartment,
  deleteDepartment,
  listDepartmentMembers,
  listDepartmentTree,
  reorderDepartment,
  toDepartmentTreeOptions,
  transferDepartmentMembers,
  updateDepartment,
  type DepartmentReorderDirection,
  type DepartmentTreeNode,
} from '@/api/departments';
import DepartmentMemberDialogs from './DepartmentMemberDialogs.vue';

type SelectionView = 'all' | 'unassigned' | string;

interface MemberSearch {
  keyword: string;
}

interface MemberQueryContext {
  readonly view: SelectionView;
  readonly includeChildren: boolean;
}

interface DepartmentFormValues {
  parentId: string | null;
  code: string;
  name: string;
  leaderUserId: string | null;
  sortOrder: number | null;
  enabled: boolean;
  description: string;
}

interface FlattenedDepartmentRow {
  readonly node: DepartmentTreeNode;
  readonly depth: number;
  readonly hasChildren: boolean;
  readonly isFirstSibling: boolean;
  readonly isLastSibling: boolean;
}

const { t } = useAppI18n();
const session = useSession();
const runtime = useQueryRuntime();
const queryClient = useQueryClient();
const membersTableRef = useTemplateRef<DataTableHandle<AdminUser>>('membersTableRef');

const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const canManageDepartments = computed(() => session.ability.value.can('manage', 'Department'));

const treeKeyword = shallowRef('');
const selectedView = shallowRef<SelectionView>('all');
const includeChildren = shallowRef(true);
const collapsedIds = shallowRef<ReadonlySet<string>>(new Set());

const drawerOpen = shallowRef(false);
const drawerContext = shallowRef<EditorContext>({ mode: 'create' });
const editingDepartment = shallowRef<DepartmentTreeNode | null>(null);
const presetParentId = shallowRef<string | null>(null);
// AI modified: closing a modal keeps its target available through the exit animation.
const deleteOpen = shallowRef(false);
const memberDialog = shallowRef<'add' | 'transfer' | 'move' | null>(null);
const pendingDeleteDept = shallowRef<DepartmentTreeNode | null>(null);
const isDeleting = shallowRef(false);
const isReorderingId = shallowRef<string | null>(null);

const addTargetDepartment = shallowRef<DepartmentTreeNode | null>(null);
const transferUserIds = shallowRef<readonly string[]>([]);
const movingDepartment = shallowRef<DepartmentTreeNode | null>(null);

const treeQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'departments-tree', 'all']),
  queryFn: ({ signal }) => listDepartmentTree({ includeDisabled: true }, signal),
  enabled: computed(() => Boolean(authContextKey.value)),
});

const unassignedCountQuery = useQuery({
  queryKey: computed(() => [authContextKey.value, 'departments-unassigned-count']),
  queryFn: async ({ signal }) => {
    const result = await listDepartmentMembers('unassigned', { page: 1, pageSize: 1 }, signal);
    return result.total;
  },
  enabled: computed(() => Boolean(authContextKey.value)),
});

// AI modified: a name-only legacy leader must remain distinguishable from explicitly clearing the field.
const legacyLeaderChoice = ':existing-leader-name:';
const leaderOptions = computed<
  SelectPaginatedOptionsSource<string, DepartmentFormValues, AdminUser, number, UserListResult>
>(() => {
  const department = editingDepartment.value;
  const selectedLabels: Record<string, string> = {};
  if (department?.leaderName)
    selectedLabels[department.leaderUserId ?? legacyLeaderChoice] = department.leaderName;
  return {
    mode: 'paginated',
    remoteSearch: true,
    selectedLabels,
    getOptionLabel: (user) => `${user.displayName} (${user.username})`,
    getOptionValue: (user) => user.id,
    query: ({ keyword }) => ({
      queryKey: [authContextKey.value, 'department-leader-options', keyword],
      initialPageParam: 1,
      queryFn: ({ pageParam, signal }) =>
        listDepartmentMembers('all', { keyword, page: pageParam, pageSize: 20 }, signal),
      getNextPageParam: (last, pages) =>
        last.records.length && pages.length * 20 < last.total ? pages.length + 1 : undefined,
    }),
  };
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

const allParentNodeIds = computed(() => {
  const ids: string[] = [];
  const walk = (nodes: readonly DepartmentTreeNode[]) => {
    for (const node of nodes) {
      if (node.children.length > 0) {
        ids.push(node.id);
        walk(node.children);
      }
    }
  };
  walk(treeQuery.data.value ?? []);
  return ids;
});

const selectedDepartment = computed(() =>
  selectedView.value !== 'all' && selectedView.value !== 'unassigned'
    ? (departmentMap.value.get(selectedView.value) ?? null)
    : null,
);

const flattenedRows = computed<readonly FlattenedDepartmentRow[]>(() => {
  const keyword = treeKeyword.value.trim().toLowerCase();
  const rows: FlattenedDepartmentRow[] = [];

  const matchesSelfOrDescendant = (node: DepartmentTreeNode): boolean => {
    if (!keyword) return true;
    const leaderText = node.leader
      ? `${node.leader.displayName} ${node.leader.username}`
      : node.leaderName;
    if (
      node.name.toLowerCase().includes(keyword) ||
      node.code.toLowerCase().includes(keyword) ||
      leaderText.toLowerCase().includes(keyword)
    ) {
      return true;
    }
    return node.children.some(matchesSelfOrDescendant);
  };

  const walk = (nodes: readonly DepartmentTreeNode[], depth: number) => {
    nodes.forEach((node, index) => {
      if (!matchesSelfOrDescendant(node)) return;
      const hasChildren = node.children.length > 0;
      rows.push({
        node,
        depth,
        hasChildren,
        isFirstSibling: index === 0,
        isLastSibling: index === nodes.length - 1,
      });
      if (hasChildren && (keyword || !collapsedIds.value.has(node.id))) {
        walk(node.children, depth + 1);
      }
    });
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

function expandAllNodes() {
  collapsedIds.value = new Set();
}

function collapseAllNodes() {
  collapsedIds.value = new Set(allParentNodeIds.value);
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
          searchable: true,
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
        name: 'leaderUserId',
        label: t('pages.system.departments.form.leader'),
        control: 'select',
        props: {
          optionsSource: leaderOptions.value,
          searchable: true,
          nullable: true,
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
      leaderUserId: current.leaderUserId ?? (current.leaderName ? legacyLeaderChoice : null),
      sortOrder: current.sortOrder,
      enabled: current.enabled,
      description: current.description,
    };
  }
  return {
    parentId: presetParentId.value,
    code: '',
    name: '',
    leaderUserId: null,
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

async function invalidateDepartmentData(clearSelection = true) {
  await queryClient.invalidateQueries({
    predicate: (entry) =>
      Array.isArray(entry.queryKey) &&
      entry.queryKey[0] === authContextKey.value &&
      // AI modified: user lists also display and filter on department membership.
      (entry.queryKey[1] === 'system-users' ||
        entry.queryKey.includes('departments-tree') ||
        entry.queryKey.includes('department-members') ||
        entry.queryKey.includes('departments-unassigned-count') ||
        entry.queryKey.includes('department-member-candidates') ||
        entry.queryKey.includes('department-leader-options')),
  });
  if (clearSelection) membersTableRef.value?.clearSelection();
  await membersTableRef.value?.refresh();
}

async function handleSubmit(values: DepartmentFormValues) {
  if (drawerContext.value.mode === 'edit' && editingDepartment.value) {
    await updateDepartment(editingDepartment.value.id, {
      parentId: values.parentId,
      name: values.name.trim(),
      leaderUserId: values.leaderUserId === legacyLeaderChoice ? undefined : values.leaderUserId,
      leaderName:
        values.leaderUserId === legacyLeaderChoice ? editingDepartment.value.leaderName : '',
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
      leaderUserId: values.leaderUserId ?? null,
      leaderName: '',
      sortOrder: values.sortOrder ?? 0,
      enabled: values.enabled,
      description: values.description.trim(),
    });
    toast.success(t('pages.system.departments.messages.created'));
  }
  await invalidateDepartmentData();
}

async function handleReorder(node: DepartmentTreeNode, direction: DepartmentReorderDirection) {
  if (isReorderingId.value) return;
  isReorderingId.value = node.id;
  try {
    await reorderDepartment(node.id, direction);
    toast.success(t('pages.system.departments.messages.reordered'));
    await invalidateDepartmentData();
  } catch (error) {
    toast.error(
      error instanceof Error ? error.message : t('pages.system.departments.messages.reorderFailed'),
    );
  } finally {
    isReorderingId.value = null;
  }
}

function openTransfer(userIds: readonly string[]) {
  transferUserIds.value = [...userIds];
  memberDialog.value = 'transfer';
}
function openMove(node: DepartmentTreeNode) {
  movingDepartment.value = node;
  memberDialog.value = 'move';
}
function openAdd(node: DepartmentTreeNode | null) {
  if (!node) return;
  addTargetDepartment.value = node;
  memberDialog.value = 'add';
}
function askDelete(node: DepartmentTreeNode) {
  pendingDeleteDept.value = node;
  deleteOpen.value = true;
}

async function confirmDeleteDepartment() {
  const target = pendingDeleteDept.value;
  if (!target || isDeleting.value) return;
  isDeleting.value = true;
  try {
    await deleteDepartment(target.id);
    toast.success(t('pages.system.departments.messages.deleted'));
    if (selectedView.value === target.id) {
      selectedView.value = 'all';
    }
    deleteOpen.value = false;
    await invalidateDepartmentData();
  } catch (error) {
    toast.error(
      error instanceof Error ? error.message : t('pages.system.departments.messages.deleteFailed'),
    );
  } finally {
    isDeleting.value = false;
  }
}

async function removeMembersFromDepartment(userIds: readonly string[], isBatch = false) {
  if (!userIds.length) return;
  // AI modified: let the action owner keep its confirmation and selection on failure.
  const result = await transferDepartmentMembers({
    userIds,
    targetDepartmentId: null,
  });
  if (!isBatch)
    toast.success(
      t('pages.system.departments.messages.membersRemoved', { count: result.updatedCount }),
    );
  await invalidateDepartmentData(!isBatch);
}

const searchDefaults: MemberSearch = { keyword: '' };

const searchFields = computed(
  () =>
    [
      {
        name: 'keyword',
        label: t('pages.system.departments.membersSearch.keyword'),
        control: 'input',
        props: {
          placeholder: t('pages.system.departments.membersSearch.keywordPlaceholder'),
        },
      },
    ] as const satisfies readonly FormField<MemberSearch>[],
);

const columns = computed<readonly DataTableColumn<AdminUser>[]>(() => {
  const base: DataTableColumn<AdminUser>[] = [
    {
      id: 'user',
      title: t('pages.system.users.columns.user'),
      field: 'displayName',
      minWidth: 220,
      hideable: false,
    },
    {
      id: 'departmentName',
      title: t('pages.system.users.columns.department'),
      field: 'departmentName',
      minWidth: 140,
      emptyText: '—',
    },
    {
      id: 'role',
      title: t('pages.system.users.columns.role'),
      field: 'roleName',
      minWidth: 130,
    },
    {
      id: 'email',
      title: t('pages.system.users.columns.email'),
      field: 'email',
      minWidth: 190,
      emptyText: '—',
    },
    {
      id: 'status',
      title: t('pages.system.users.columns.status'),
      field: 'enabled',
      width: 100,
      align: 'center',
    },
  ];
  if (canManageDepartments.value) {
    base.push({
      id: 'actions',
      title: t('common.actions'),
      width: 160,
      align: 'right',
      fixed: 'right',
      hideable: false,
      lockPosition: true,
    });
  }
  return base;
});

const memberQueryContext = computed<MemberQueryContext>(() => ({
  view: selectedView.value,
  includeChildren: includeChildren.value,
}));

const membersQuery = (
  request: TableRequest<MemberSearch, MemberQueryContext>,
): TableQuery<AdminUser> => ({
  queryKey: [
    authContextKey.value,
    'department-members',
    request.context.view,
    request.context.includeChildren,
    request.search.keyword,
    request.page,
    request.pageSize,
  ],
  queryFn: ({ signal }) =>
    listDepartmentMembers(
      request.context.view,
      {
        keyword: request.search.keyword,
        includeChildren: request.context.includeChildren,
        page: request.page,
        pageSize: request.pageSize,
      },
      signal,
    ),
  enabled: Boolean(authContextKey.value),
});

const batchActions = computed<readonly TableBatchAction<AdminUser>[]>(() => {
  if (!canManageDepartments.value) return [];
  const actions: TableBatchAction<AdminUser>[] = [];
  if (selectedView.value !== 'unassigned') {
    actions.push({
      id: 'batch-remove',
      label: t('pages.system.departments.actions.batchRemove'),
      variant: 'destructive',
      eligible: (row) => Boolean(row.departmentId),
      execute: async (ids) => {
        await removeMembersFromDepartment(ids.map(String), true);
      },
    });
  }
  return actions;
});

function getMemberRowActions(row: AdminUser): readonly TableRowAction[] {
  if (!canManageDepartments.value) return [];
  return [
    {
      id: 'transfer',
      label: t('pages.system.departments.actions.transferMember'),
      onClick: () => {
        openTransfer([row.id]);
      },
    },
    {
      id: 'remove',
      label: t('pages.system.departments.actions.removeMember'),
      variant: 'destructive',
      visible: Boolean(row.departmentId),
      confirm: {
        title: t('pages.system.departments.confirm.removeMemberTitle'),
        description: t('pages.system.departments.confirm.removeMemberDescription', {
          name: row.displayName,
        }),
        confirmLabel: t('pages.system.departments.actions.removeMember'),
      },
      onClick: () => removeMembersFromDepartment([row.id]),
    },
  ];
}

const tableHeading = computed(() => {
  if (selectedView.value === 'unassigned') {
    return t('pages.system.departments.unassignedMembersTitle');
  }
  if (selectedDepartment.value) {
    return includeChildren.value
      ? t('pages.system.departments.membersOf', { name: selectedDepartment.value.name })
      : t('pages.system.departments.directMembersOf', { name: selectedDepartment.value.name });
  }
  return t('pages.system.departments.allMembersTitle');
});

function getInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : '?';
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col gap-4 lg:flex-row">
    <!-- Left panel: Organization Tree -->
    <section
      class="flex w-full shrink-0 flex-col overflow-hidden rounded-xl border border-border/60 bg-card lg:w-80"
      :aria-label="t('pages.system.departments.treeRegion')"
    >
      <div class="flex items-center justify-between gap-2 border-b border-border/60 px-3.5 py-3">
        <div class="flex items-center gap-2">
          <Network class="size-4 text-primary" aria-hidden="true" />
          <h2 class="text-sm font-semibold text-foreground">
            {{ t('pages.system.departments.treeTitle') }}
          </h2>
        </div>
        <div class="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            class="size-7 text-muted-foreground"
            :aria-label="t('pages.system.departments.expandAll')"
            :title="t('pages.system.departments.expandAll')"
            @click="expandAllNodes"
          >
            <ChevronsUpDown class="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            class="size-7 text-muted-foreground"
            :aria-label="t('pages.system.departments.collapseAll')"
            :title="t('pages.system.departments.collapseAll')"
            @click="collapseAllNodes"
          >
            <ChevronsDownUp class="size-3.5" aria-hidden="true" />
          </Button>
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
      </div>

      <div class="space-y-1.5 border-b border-border/60 p-3">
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
          :variant="selectedView === 'all' ? 'secondary' : 'ghost'"
          size="sm"
          class="h-8 w-full justify-start gap-2 text-xs"
          @click="selectedView = 'all'"
        >
          <Building2 class="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span>{{ t('pages.system.departments.allDepartments') }}</span>
        </Button>
        <Button
          :variant="selectedView === 'unassigned' ? 'secondary' : 'ghost'"
          size="sm"
          class="h-8 w-full justify-start gap-2 text-xs"
          @click="selectedView = 'unassigned'"
        >
          <UserX class="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span>{{ t('pages.system.departments.unassignedDepartments') }}</span>
          <span
            v-if="unassignedCountQuery.data.value !== undefined"
            class="ml-auto font-mono text-[11px] text-muted-foreground"
          >
            {{ unassignedCountQuery.data.value }}
          </span>
        </Button>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto p-2 [scrollbar-width:thin]">
        <div v-if="treeQuery.isPending.value && !treeQuery.isFetched.value" class="space-y-2 p-2">
          <Skeleton v-for="idx in 4" :key="idx" class="h-9 w-full rounded-lg" />
        </div>

        <div
          v-else-if="treeQuery.isError.value || treeQuery.isPending.value"
          role="alert"
          class="space-y-2 p-2 text-sm"
        >
          <p>{{ t('table.loadFailed') }}</p>
          <Button
            size="sm"
            variant="outline"
            :disabled="treeQuery.isFetching.value"
            @click="treeQuery.refetch()"
            >{{ t('common.retry') }}</Button
          >
        </div>
        <p
          v-else-if="!flattenedRows.length"
          class="px-3 py-8 text-center text-xs text-muted-foreground"
        >
          {{ t('pages.system.departments.emptyTree') }}
        </p>

        <ul v-else class="space-y-1">
          <li
            v-for="{ node, depth, hasChildren, isFirstSibling, isLastSibling } in flattenedRows"
            :key="node.id"
            class="group flex items-center gap-0.5 rounded-lg pr-1 transition-colors"
            :class="
              selectedView === node.id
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
              class="h-8 min-w-0 flex-1 justify-start gap-1.5 px-1.5 text-left font-normal hover:bg-transparent"
              @click="selectedView = node.id"
            >
              <span class="truncate text-xs font-medium">{{ node.name }}</span>
              <Badge v-if="!node.enabled" variant="outline" class="h-4 px-1 text-[10px]">
                {{ t('pages.system.departments.statusDisabled') }}
              </Badge>
              <span
                class="ml-auto shrink-0 font-mono text-[11px] text-muted-foreground"
                :title="
                  hasChildren
                    ? t('pages.system.departments.countTooltip', {
                        direct: node.userCount,
                        total: node.totalUserCount ?? node.userCount,
                      })
                    : undefined
                "
              >
                {{
                  hasChildren && (node.totalUserCount ?? node.userCount) !== node.userCount
                    ? `${node.userCount}/${node.totalUserCount}`
                    : node.userCount
                }}
              </span>
            </Button>

            <div
              v-if="canManageDepartments"
              class="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
            >
              <Button
                variant="ghost"
                size="icon"
                class="size-5 text-muted-foreground hover:text-foreground"
                :disabled="isFirstSibling || Boolean(isReorderingId)"
                :aria-label="t('pages.system.departments.actions.moveUpLabel', { name: node.name })"
                @click="handleReorder(node, 'up')"
              >
                <ArrowUp class="size-3" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                class="size-5 text-muted-foreground hover:text-foreground"
                :disabled="isLastSibling || Boolean(isReorderingId)"
                :aria-label="
                  t('pages.system.departments.actions.moveDownLabel', { name: node.name })
                "
                @click="handleReorder(node, 'down')"
              >
                <ArrowDown class="size-3" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                class="size-5 text-muted-foreground hover:text-foreground"
                :aria-label="
                  t('pages.system.departments.actions.moveParentLabel', { name: node.name })
                "
                @click="openMove(node)"
              >
                <FolderInput class="size-3" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                class="size-5 text-muted-foreground hover:text-foreground"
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
                class="size-5 text-muted-foreground hover:text-foreground"
                :aria-label="t('pages.system.departments.actions.editLabel', { name: node.name })"
                @click="openEdit(node)"
              >
                <Pencil class="size-3" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                class="size-5 text-muted-foreground hover:text-destructive"
                :aria-label="t('pages.system.departments.actions.deleteLabel', { name: node.name })"
                @click="askDelete(node)"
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
        <div class="min-w-0 space-y-1">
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
          <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span
              v-if="selectedDepartment.leader"
              class="inline-flex items-center gap-1.5 rounded-full bg-muted/70 py-0.5 pr-2 pl-1 text-foreground"
            >
              <span
                class="flex size-4 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/15 text-[10px] font-medium text-primary"
              >
                <img
                  v-if="selectedDepartment.leader.avatarUrl"
                  :src="selectedDepartment.leader.avatarUrl"
                  :alt="selectedDepartment.leader.displayName"
                  class="size-full object-cover"
                />
                <span v-else>{{ getInitial(selectedDepartment.leader.displayName) }}</span>
              </span>
              <span>
                {{
                  t('pages.system.departments.leaderLabel', {
                    name: selectedDepartment.leader.displayName,
                  })
                }}
              </span>
            </span>
            <span v-else-if="selectedDepartment.leaderName">
              {{
                t('pages.system.departments.leaderLabel', { name: selectedDepartment.leaderName })
              }}
            </span>
            <span
              v-if="
                (selectedDepartment.leader || selectedDepartment.leaderName) &&
                selectedDepartment.description
              "
            >
              ·
            </span>
            <span v-if="selectedDepartment.description">{{ selectedDepartment.description }}</span>
          </div>
        </div>
        <div v-if="canManageDepartments" class="flex flex-wrap shrink-0 items-center gap-2">
          <Button size="sm" @click="openAdd(selectedDepartment)">
            <UserPlus class="size-3.5" aria-hidden="true" />
            <span>{{ t('pages.system.departments.actions.addMembers') }}</span>
          </Button>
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
        :query-context="memberQueryContext"
        :columns="columns"
        :search-fields="searchFields"
        :search-defaults="searchDefaults"
        :selectable="canManageDepartments"
        :batch-actions="batchActions"
        search-summary
        :page-size="20"
        :page-size-options="[10, 20, 50]"
      >
        <template #toolbar="{ selectedIds }">
          <div
            class="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3 max-md:basis-full"
          >
            <p class="shrink-0 text-sm font-semibold">
              {{ tableHeading }}
            </p>
            <!-- AI modified: the destination editor owns confirmation and clears selection only after saving. -->
            <Button
              v-if="canManageDepartments && selectedIds.length"
              size="sm"
              variant="outline"
              @click="openTransfer(selectedIds.map(String))"
            >
              {{ t('pages.system.departments.actions.batchTransfer') }}
            </Button>
            <Label
              v-if="selectedDepartment"
              class="flex cursor-pointer items-center gap-2 text-xs font-normal text-muted-foreground"
            >
              <Switch
                size="sm"
                :model-value="includeChildren"
                @update:model-value="includeChildren = Boolean($event)"
              />
              <span>{{ t('pages.system.departments.includeChildren') }}</span>
            </Label>
          </div>
        </template>

        <template #cell-user="{ row }">
          <div class="flex min-w-0 items-center gap-2.5">
            <span
              class="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-xs font-medium text-muted-foreground"
            >
              <img
                v-if="row.avatarUrl"
                :src="row.avatarUrl"
                :alt="row.displayName"
                class="size-full object-cover"
              />
              <span v-else>{{ getInitial(row.displayName) }}</span>
            </span>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <p class="truncate font-medium text-foreground">{{ row.displayName }}</p>
                <Badge
                  v-if="selectedDepartment?.leaderUserId === row.id"
                  variant="secondary"
                  class="h-4 px-1.5 text-[10px]"
                >
                  {{ t('pages.system.departments.leaderBadge') }}
                </Badge>
              </div>
              <p class="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                {{ row.username }}
              </p>
            </div>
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

        <template #cell-actions="{ row }">
          <TableRowActions :actions="getMemberRowActions(row)" :row-label="row.displayName" />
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

    <DepartmentMemberDialogs
      :active-dialog="memberDialog"
      :auth-context-key="authContextKey"
      :tree-nodes="treeQuery.data.value ?? []"
      :add-target-department="addTargetDepartment"
      :transfer-user-ids="transferUserIds"
      :moving-department="movingDepartment"
      @close="memberDialog = null"
      @changed="invalidateDepartmentData"
    />

    <AlertDialog :open="deleteOpen" @update:open="(open) => !isDeleting && (deleteOpen = open)">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{
            t('pages.system.departments.confirm.deleteTitle')
          }}</AlertDialogTitle>
          <AlertDialogDescription>
            {{
              t('pages.system.departments.confirm.deleteDescription', {
                name: pendingDeleteDept?.name,
              })
            }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="isDeleting">{{ t('common.cancel') }}</AlertDialogCancel>
          <Button variant="destructive" :disabled="isDeleting" @click="confirmDeleteDepartment">
            <LoaderCircle v-if="isDeleting" class="size-4 animate-spin" aria-hidden="true" />
            {{ t('common.delete') }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
