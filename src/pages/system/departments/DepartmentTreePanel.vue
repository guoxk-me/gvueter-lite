<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FolderInput,
  Network,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserX,
} from '@lucide/vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppI18n } from '@/locales';
import type { DepartmentReorderDirection, DepartmentTreeNode } from '@/api/departments';

// AI modified: tree search and expansion belong to the panel, selection also drives the member table.
const props = defineProps<{
  nodes: readonly DepartmentTreeNode[];
  unassignedCount?: number;
  canManageDepartments: boolean;
  isReorderingId: string | null;
  isLoading: boolean;
  hasError: boolean;
  isFetching: boolean;
}>();
const selectedView = defineModel<string>({ required: true });
const emit = defineEmits<{
  retry: [];
  create: [parentId: string | null];
  edit: [node: DepartmentTreeNode];
  remove: [node: DepartmentTreeNode];
  move: [node: DepartmentTreeNode];
  reorder: [node: DepartmentTreeNode, direction: DepartmentReorderDirection];
}>();
interface FlattenedDepartmentRow {
  readonly node: DepartmentTreeNode;
  readonly depth: number;
  readonly hasChildren: boolean;
  readonly isFirstSibling: boolean;
  readonly isLastSibling: boolean;
}

const { t } = useAppI18n();
const treeKeyword = shallowRef('');
const collapsedIds = shallowRef<ReadonlySet<string>>(new Set());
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
  walk(props.nodes);
  return ids;
});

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

  walk(props.nodes, 0);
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
</script>
<template>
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
          @click="emit('create', null)"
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
          v-if="unassignedCount !== undefined"
          class="ml-auto font-mono text-[11px] text-muted-foreground"
        >
          {{ unassignedCount }}
        </span>
      </Button>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto p-2 [scrollbar-width:thin]">
      <div v-if="isLoading" class="space-y-2 p-2">
        <Skeleton v-for="idx in 4" :key="idx" class="h-9 w-full rounded-lg" />
      </div>

      <div v-else-if="hasError" role="alert" class="space-y-2 p-2 text-sm">
        <p>{{ t('table.loadFailed') }}</p>
        <Button size="sm" variant="outline" :disabled="isFetching" @click="emit('retry')">{{
          t('common.retry')
        }}</Button>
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
              @click="emit('reorder', node, 'up')"
            >
              <ArrowUp class="size-3" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              class="size-5 text-muted-foreground hover:text-foreground"
              :disabled="isLastSibling || Boolean(isReorderingId)"
              :aria-label="t('pages.system.departments.actions.moveDownLabel', { name: node.name })"
              @click="emit('reorder', node, 'down')"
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
              @click="emit('move', node)"
            >
              <FolderInput class="size-3" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              class="size-5 text-muted-foreground hover:text-foreground"
              :aria-label="t('pages.system.departments.actions.addChildLabel', { name: node.name })"
              @click="emit('create', node.id)"
            >
              <Plus class="size-3" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              class="size-5 text-muted-foreground hover:text-foreground"
              :aria-label="t('pages.system.departments.actions.editLabel', { name: node.name })"
              @click="emit('edit', node)"
            >
              <Pencil class="size-3" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              class="size-5 text-muted-foreground hover:text-destructive"
              :aria-label="t('pages.system.departments.actions.deleteLabel', { name: node.name })"
              @click="emit('remove', node)"
            >
              <Trash2 class="size-3" aria-hidden="true" />
            </Button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
