<script setup lang="ts">
import { PageContainer } from '@/components/layout';
import { formatInitial } from '@/utils';
import { computed, shallowRef, useTemplateRef } from 'vue';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { toast } from 'vue-sonner';
import { LoaderCircle, Pencil, Plus, UserPlus } from '@lucide/vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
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
import type { FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import { useSession } from '@/auth/session';
import { useQueryRuntime } from '@/query/runtime';
import { usersQueryKeys, type AdminUser } from '@/api/users';
import {
  departmentsQueryKeys,
  deleteDepartment,
  listDepartmentMembers,
  listDepartmentTree,
  reorderDepartment,
  transferDepartmentMembers,
  type DepartmentReorderDirection,
  type DepartmentTreeNode,
} from '@/api/departments';
import DepartmentMemberDialogs from './DepartmentMemberDialogs.vue';
import DepartmentTreePanel from './DepartmentTreePanel.vue';
import DepartmentFormDrawer from './DepartmentFormDrawer.vue';
type SelectionView = 'all' | 'unassigned' | string;

interface MemberSearch {
  keyword: string;
}

interface MemberQueryContext {
  readonly view: SelectionView;
  readonly includeChildren: boolean;
}

const { t } = useAppI18n();
const session = useSession();
const runtime = useQueryRuntime();
const queryClient = useQueryClient();
const membersTableRef = useTemplateRef<DataTableHandle<AdminUser>>('membersTableRef');

const authContextKey = computed(() => runtime.identity.value?.context ?? '');
const canManageDepartments = computed(() => session.ability.value.can('manage', 'Department'));

const selectedView = shallowRef<SelectionView>('all');
const includeChildren = shallowRef(true);
// AI modified: closing a modal keeps its target available through the exit animation.
const editor = useTemplateRef('editor');
const deleteOpen = shallowRef(false);
const memberDialog = shallowRef<'add' | 'transfer' | 'move' | null>(null);
const pendingDeleteDept = shallowRef<DepartmentTreeNode | null>(null);
const isDeleting = shallowRef(false);
const isReorderingId = shallowRef<string | null>(null);

const addTargetDepartment = shallowRef<DepartmentTreeNode | null>(null);
const transferUserIds = shallowRef<readonly string[]>([]);
const movingDepartment = shallowRef<DepartmentTreeNode | null>(null);

const treeQuery = useQuery({
  queryKey: computed(() => [...departmentsQueryKeys.tree(authContextKey.value), 'all']),
  queryFn: ({ signal }) => listDepartmentTree({ includeDisabled: true }, signal),
  enabled: computed(() => Boolean(authContextKey.value)),
});

const unassignedCountQuery = useQuery({
  queryKey: computed(() => departmentsQueryKeys.unassigned(authContextKey.value)),
  queryFn: async ({ signal }) => {
    const result = await listDepartmentMembers('unassigned', { page: 1, pageSize: 1 }, signal);
    return result.total;
  },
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
  selectedView.value !== 'all' && selectedView.value !== 'unassigned'
    ? (departmentMap.value.get(selectedView.value) ?? null)
    : null,
);

async function invalidateDepartmentData(clearSelection = true) {
  // AI modified: a transfer changes membership, candidate lists and the department shown on user rows.
  const context = authContextKey.value;
  const keys = [
    usersQueryKeys.list(context),
    departmentsQueryKeys.tree(context),
    departmentsQueryKeys.members(context),
    departmentsQueryKeys.unassigned(context),
    departmentsQueryKeys.candidates(context),
    departmentsQueryKeys.leaders(context),
  ];
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  if (clearSelection) membersTableRef.value?.clearSelection();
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
    ...departmentsQueryKeys.members(authContextKey.value),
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
</script>

<template>
  <PageContainer layout="split" as="div" class="max-w-none">
    <DepartmentTreePanel
      v-model="selectedView"
      :nodes="treeQuery.data.value ?? []"
      :unassigned-count="unassignedCountQuery.data.value"
      :can-manage-departments="canManageDepartments"
      :is-reordering-id="isReorderingId"
      @create="editor?.openCreate($event)"
      @edit="editor?.openEdit($event)"
      @move="openMove"
      @remove="askDelete"
      @reorder="handleReorder"
      :is-loading="treeQuery.isPending.value && !treeQuery.isFetched.value"
      :has-error="treeQuery.isError.value || treeQuery.isPending.value"
      :is-fetching="treeQuery.isFetching.value"
      @retry="treeQuery.refetch()"
    />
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
                <span v-else>{{ formatInitial(selectedDepartment.leader.displayName) }}</span>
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
          <Button size="sm" variant="outline" @click="editor?.openCreate(selectedDepartment.id)">
            <Plus class="size-3.5" aria-hidden="true" />
            <span>{{ t('pages.system.departments.actions.createChild') }}</span>
          </Button>
          <Button size="sm" variant="outline" @click="editor?.openEdit(selectedDepartment)">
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
              <span v-else>{{ formatInitial(row.displayName) }}</span>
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

    <DepartmentFormDrawer
      ref="editor"
      :auth-context-key="authContextKey"
      :nodes="treeQuery.data.value ?? []"
      :invalidate-department-data="invalidateDepartmentData"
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
  </PageContainer>
</template>
