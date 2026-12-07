<script setup lang="ts">
import { formatInitial } from '@/utils';

import { computed, shallowRef, watch } from 'vue';
import { useInfiniteQuery } from '@tanstack/vue-query';
import { z } from 'zod';
import { toast } from 'vue-sonner';
import { LoaderCircle, Search } from '@lucide/vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { FormDialog, type EditorContext, type FormField } from '@/components/form';
import { useAppI18n } from '@/locales';
import {
  departmentsQueryKeys,
  collectSubtreeIds,
  listDepartmentMembers,
  toDepartmentTreeOptions,
  transferDepartmentMembers,
  updateDepartment,
  type DepartmentTreeNode,
} from '@/api/departments';

interface TransferFormValues {
  targetDepartmentId: string | null;
}

interface MoveDepartmentFormValues {
  parentId: string | null;
}

const props = defineProps<{
  authContextKey: string;
  treeNodes: readonly DepartmentTreeNode[];
  activeDialog: 'add' | 'transfer' | 'move' | null;
  addTargetDepartment: DepartmentTreeNode | null;
  transferUserIds: readonly string[];
  movingDepartment: DepartmentTreeNode | null;
}>();

const emit = defineEmits<{
  close: [];
  changed: [];
}>();

const { t } = useAppI18n();

// --- 1. Add Members Dialog ---

const addOpen = computed(() => props.activeDialog === 'add');
const addSearch = shallowRef('');
const selectedAddIds = shallowRef<ReadonlySet<string>>(new Set());
const isAddingMembers = shallowRef(false);
// AI modified: selection spans pages, but one transfer accepts at most 100 distinct members.
const memberLimit = 100;
const hasReachedMemberLimit = computed(() => selectedAddIds.value.size >= memberLimit);

watch(addOpen, (open) => {
  if (open) {
    addSearch.value = '';
    selectedAddIds.value = new Set();
  }
});

// AI modified: keep searching beyond a first page that contains only current members.
const candidatesQuery = useInfiniteQuery({
  queryKey: computed(() => [
    ...departmentsQueryKeys.candidates(props.authContextKey),
    addSearch.value.trim(),
  ]),
  initialPageParam: 1,
  getNextPageParam: (last: Awaited<ReturnType<typeof listDepartmentMembers>>, pages) =>
    last.records.length > 0 && pages.length * 100 < last.total ? pages.length + 1 : undefined,
  queryFn: ({ signal, pageParam }) =>
    listDepartmentMembers(
      'all',
      {
        keyword: addSearch.value.trim() || undefined,
        page: pageParam,
        pageSize: 100,
      },
      signal,
    ),
  enabled: computed(() => Boolean(props.authContextKey) && addOpen.value),
});

const candidateUsers = computed(() => {
  const targetId = props.addTargetDepartment?.id;
  if (!targetId) return [];
  return (candidatesQuery.data.value?.pages.flatMap((page) => page.records) ?? []).filter(
    (user) => user.departmentId !== targetId,
  );
});

function toggleCandidate(userId: string) {
  if (isAddingMembers.value) return;
  const next = new Set(selectedAddIds.value);
  if (next.has(userId)) next.delete(userId);
  else if (!hasReachedMemberLimit.value) next.add(userId);
  else return;
  selectedAddIds.value = next;
}

async function submitAddMembers() {
  const target = props.addTargetDepartment;
  const userIds = Array.from(selectedAddIds.value);
  if (!target || !userIds.length || isAddingMembers.value) return;
  isAddingMembers.value = true;
  try {
    const result = await transferDepartmentMembers({
      userIds,
      targetDepartmentId: target.id,
    });
    toast.success(
      t('pages.system.departments.messages.membersAdded', { count: result.updatedCount }),
    );
    emit('close');
    emit('changed');
  } catch (error) {
    toast.error(
      error instanceof Error
        ? error.message
        : t('pages.system.departments.messages.memberActionFailed'),
    );
  } finally {
    isAddingMembers.value = false;
  }
}

// --- 2. Transfer Members FormDialog ---

const transferOpen = computed(() => props.activeDialog === 'transfer');
const transferContext = computed<EditorContext>(() => ({
  mode: 'edit',
  id: props.transferUserIds.join(','),
}));

const transferTreeOptions = computed(() => toDepartmentTreeOptions(props.treeNodes));

const transferFields = computed(
  () =>
    [
      {
        name: 'targetDepartmentId',
        label: t('pages.system.departments.dialogs.transferTargetLabel'),
        control: 'tree-select',
        rule: z
          .string()
          .nullable()
          .refine(
            (value) => Boolean(value),
            t('pages.system.departments.dialogs.transferTargetPlaceholder'),
          ),
        props: {
          nodes: transferTreeOptions.value,
          nullable: false,
          searchable: true,
          placeholder: t('pages.system.departments.dialogs.transferTargetPlaceholder'),
        },
      },
    ] as const satisfies readonly FormField<TransferFormValues>[],
);

function loadTransferForm(): TransferFormValues {
  return { targetDepartmentId: null };
}

async function submitTransferForm(values: TransferFormValues) {
  if (!values.targetDepartmentId || !props.transferUserIds.length) return;
  const result = await transferDepartmentMembers({
    userIds: props.transferUserIds,
    targetDepartmentId: values.targetDepartmentId,
  });
  toast.success(
    t('pages.system.departments.messages.membersTransferred', {
      count: result.updatedCount,
      department: result.targetDepartmentName ?? '',
    }),
  );
  emit('changed');
}

// --- 3. Quick Move Department FormDialog ---

const moveOpen = computed(() => props.activeDialog === 'move');
const moveContext = computed<EditorContext>(() => ({
  mode: 'edit',
  id: props.movingDepartment?.id ?? '',
}));

const moveTreeOptions = computed(() => {
  const disabledIds = props.movingDepartment
    ? collectSubtreeIds(props.movingDepartment)
    : new Set<string>();
  return toDepartmentTreeOptions(props.treeNodes, disabledIds);
});

const moveFields = computed(
  () =>
    [
      {
        name: 'parentId',
        label: t('pages.system.departments.dialogs.moveDeptTargetLabel'),
        control: 'tree-select',
        props: {
          nodes: moveTreeOptions.value,
          nullable: true,
          searchable: true,
          placeholder: t('pages.system.departments.form.parentPlaceholder'),
        },
      },
    ] as const satisfies readonly FormField<MoveDepartmentFormValues>[],
);

function loadMoveForm(): MoveDepartmentFormValues {
  return { parentId: props.movingDepartment?.parentId ?? null };
}

async function submitMoveForm(values: MoveDepartmentFormValues) {
  const dept = props.movingDepartment;
  if (!dept) return;
  // AI modified: moving a node must preserve details edited after the dialog opened.
  await updateDepartment(dept.id, { parentId: values.parentId });
  toast.success(t('pages.system.departments.messages.moved'));
  emit('changed');
}
</script>

<template>
  <!-- Add Members Dialog -->
  <Dialog :open="addOpen" @update:open="(open) => !open && !isAddingMembers && emit('close')">
    <DialogContent :show-close-button="!isAddingMembers" class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>
          {{
            t('pages.system.departments.dialogs.addMembersTitle', {
              name: addTargetDepartment?.name ?? '',
            })
          }}
        </DialogTitle>
        <DialogDescription>
          {{ t('pages.system.departments.dialogs.addMembersDescription') }}
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-3">
        <div class="relative">
          <Search
            class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            :disabled="isAddingMembers"
            :model-value="addSearch"
            :placeholder="t('pages.system.departments.dialogs.addMembersSearchPlaceholder')"
            class="h-8 pl-8 text-xs"
            @update:model-value="addSearch = String($event)"
          />
        </div>

        <div
          class="max-h-72 overflow-y-auto rounded-lg border border-border/60 p-1.5 [scrollbar-width:thin]"
        >
          <div v-if="candidatesQuery.isPending.value" class="space-y-2 p-2">
            <Skeleton v-for="idx in 4" :key="idx" class="h-10 w-full rounded-md" />
          </div>

          <div
            v-else-if="!candidateUsers.length && candidatesQuery.isError.value"
            role="alert"
            class="flex flex-col items-center gap-2 py-8 text-center text-xs text-destructive"
          >
            <p>{{ t('form.loadFailed') }}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="candidatesQuery.isFetching.value"
              @click="candidatesQuery.refetch()"
            >
              {{ t('common.retry') }}
            </Button>
          </div>

          <p
            v-else-if="
              !candidateUsers.length &&
              !candidatesQuery.hasNextPage.value &&
              !candidatesQuery.isError.value
            "
            class="py-8 text-center text-xs text-muted-foreground"
          >
            {{ t('pages.system.departments.dialogs.addMembersEmpty') }}
          </p>

          <ul v-else class="space-y-1">
            <li
              v-for="candidate in candidateUsers"
              :key="candidate.id"
              class="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-xs transition-colors hover:bg-muted/60"
              @click="toggleCandidate(candidate.id)"
            >
              <Checkbox
                :aria-label="`${candidate.displayName} (${candidate.username})`"
                :disabled="
                  isAddingMembers || (hasReachedMemberLimit && !selectedAddIds.has(candidate.id))
                "
                :model-value="selectedAddIds.has(candidate.id)"
                @click.stop
                @update:model-value="toggleCandidate(candidate.id)"
              />
              <span
                class="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-[11px] font-medium text-muted-foreground"
              >
                <img
                  v-if="candidate.avatarUrl"
                  :src="candidate.avatarUrl"
                  :alt="candidate.displayName"
                  class="size-full object-cover"
                />
                <span v-else>{{ formatInitial(candidate.displayName) }}</span>
              </span>
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium text-foreground">{{ candidate.displayName }}</p>
                <p class="truncate font-mono text-[11px] text-muted-foreground">
                  {{ candidate.username }}
                </p>
              </div>
              <Badge variant="outline" class="shrink-0 text-[10px]">
                {{
                  candidate.departmentName
                    ? t('pages.system.departments.dialogs.currentDeptTag', {
                        name: candidate.departmentName,
                      })
                    : t('pages.system.departments.dialogs.unassignedTag')
                }}
              </Badge>
            </li>
          </ul>
          <div
            v-if="candidateUsers.length && candidatesQuery.isError.value"
            role="alert"
            class="mt-1.5 flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-2.5 py-1.5 text-xs text-destructive"
          >
            <span>{{ t('form.loadFailed') }}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="candidatesQuery.isFetching.value"
              @click="candidatesQuery.fetchNextPage()"
            >
              {{ t('common.retry') }}
            </Button>
          </div>
          <Button
            v-else-if="candidatesQuery.hasNextPage.value"
            type="button"
            variant="outline"
            size="sm"
            :disabled="candidatesQuery.isFetching.value"
            @click="candidatesQuery.fetchNextPage()"
          >
            {{ t('form.select.loadMore') }}
          </Button>
        </div>
      </div>

      <DialogFooter>
        <p v-if="hasReachedMemberLimit" role="status" class="text-sm text-muted-foreground">
          {{ t('pages.system.departments.dialogs.memberLimit', { count: memberLimit }) }}
        </p>
        <Button variant="outline" :disabled="isAddingMembers" @click="emit('close')">
          {{ t('common.cancel') }}
        </Button>
        <Button :disabled="!selectedAddIds.size || isAddingMembers" @click="submitAddMembers">
          <LoaderCircle v-if="isAddingMembers" class="size-4 animate-spin" aria-hidden="true" />
          {{
            t('pages.system.departments.dialogs.addMembersSubmit', {
              count: selectedAddIds.size,
            })
          }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- Transfer Members FormDialog -->
  <FormDialog
    :open="transferOpen"
    :context="transferContext"
    :title="t('pages.system.departments.dialogs.transferTitle')"
    :description="
      t('pages.system.departments.dialogs.transferDescription', {
        count: transferUserIds.length,
      })
    "
    :fields="transferFields"
    :load="loadTransferForm"
    :submit="submitTransferForm"
    @update:open="(open) => !open && emit('close')"
  />

  <!-- Quick Move Department FormDialog -->
  <FormDialog
    :open="moveOpen"
    :context="moveContext"
    :title="
      movingDepartment
        ? t('pages.system.departments.dialogs.moveDeptTitle', { name: movingDepartment.name })
        : ''
    "
    :description="t('pages.system.departments.dialogs.moveDeptDescription')"
    :fields="moveFields"
    :load="loadMoveForm"
    :submit="submitMoveForm"
    @update:open="(open) => !open && emit('close')"
  />
</template>
