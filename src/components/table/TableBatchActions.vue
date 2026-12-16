<script setup lang="ts" generic="T extends object">
import { computed, onScopeDispose, shallowRef } from 'vue';
import { MoreHorizontal, X } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ApiError } from '@/http';
import { isDefiniteRejection } from '@/query/error-policy';
import { useQueryRuntime } from '@/query/runtime';
import { createClientId } from '@/utils';
import { useAppI18n } from '@/locales';
import type { TableBatchAction, TableBatchFailure } from './types';

const { t } = useAppI18n();

const props = defineProps<{
  tableId: string;
  actions?: readonly TableBatchAction<T>[];
  selected: readonly T[];
  paginated: boolean;
  rowId: (row: T) => string | number;
  disabled: boolean;
}>();
const emit = defineEmits<{
  completed: [ids: readonly (string | number)[], label: string];
  partial: [ids: readonly (string | number)[]];
  clear: [];
}>();
const isMoreOpen = shallowRef(false);
const isOpen = shallowRef(false);
const isPending = shallowRef(false);
const choice = shallowRef<{ action: TableBatchAction<T>; ids: readonly (string | number)[] }>();
const error = shallowRef('');
const succeeded = shallowRef(0);
const isInvalidResult = shallowRef(false);
const failures = shallowRef<readonly TableBatchFailure[]>([]);
let mounted = true;
onScopeDispose(() => {
  mounted = false;
});

const allActions = computed(() => props.actions ?? []);
const inlineActions = computed(() => allActions.value.slice(0, 3));
const overflowActions = computed(() => allActions.value.slice(3));

// AI modified: recheck eligibility after a refresh without expanding the confirmed selection.
const currentAction = computed(() =>
  allActions.value.find((entry) => entry.id === choice.value?.action.id),
);
// AI modified: scope duplicate protection to the account, table, action and overlapping rows.
const runtime = useQueryRuntime();
const resource = computed(() => 'batch:' + props.tableId);
const confirmedIds = computed(() => {
  const action = currentAction.value;
  const target = choice.value;
  if (!action || !target) return [];
  const eligible = new Set(eligibleIds(action));
  if (failures.value.length)
    return failures.value.map(({ id }) => id).filter((id) => eligible.has(id));
  return target.ids.every((id) => eligible.has(id)) ? target.ids : [];
});

const conflicts = computed(() => {
  const ids = new Set(confirmedIds.value);
  return runtime.operations.pending.value.filter(
    (op) =>
      op.accountId === runtime.identity.value?.accountId &&
      op.resource === resource.value &&
      op.action === currentAction.value?.id &&
      op.batchIds?.some((id) => ids.has(id)),
  );
});

const unresolved = computed(() => conflicts.value.filter((op) => op.status === 'unknown'));
const hasConflict = computed(() => conflicts.value.length > 0);
// AI modified: a read failure or inconclusive check never releases a write marker.
async function verifyBatch(
  operationId: string,
  action: TableBatchAction<T>,
  ids: readonly (string | number)[],
) {
  if (!action.verify) return false;
  const generation = runtime.generation.value;
  runtime.operations.update(operationId, { verificationAttempted: true });
  try {
    if (!(await action.verify(ids)) || generation !== runtime.generation.value) return false;
    runtime.operations.remove(operationId);
    return true;
  } catch {
    return false;
  }
}
async function recheck(operationId: string) {
  const op = unresolved.value.find((entry) => entry.operationId === operationId);
  const action = currentAction.value;
  if (!op?.batchIds || !action || isPending.value) return;
  isPending.value = true;
  const resolved = await verifyBatch(operationId, action, op.batchIds);
  if (!mounted) return;
  isPending.value = false;
  if (resolved) setDialogOpen(false);
  else error.value = t('table.batch.inconclusive');
}
function eligibleIds(action: TableBatchAction<T>) {
  return props.selected.filter((row) => action.eligible?.(row) ?? true).map(props.rowId);
}
function isActionEnabled(action: TableBatchAction<T>) {
  return !props.disabled && props.selected.some((row) => action.eligible?.(row) ?? true);
}
function setDialogOpen(open: boolean) {
  if (isPending.value) return;
  isOpen.value = open;
  // AI modified: retain the chosen action until the closing dialog releases focus.
}
function choose(action: TableBatchAction<T>) {
  // AI modified: confirm and submit the same eligible IDs even if a background read updates the list.
  const ids = eligibleIds(action);
  if (!ids.length || props.disabled) return;
  isMoreOpen.value = false;
  error.value = '';
  succeeded.value = 0;
  isInvalidResult.value = false;
  failures.value = [];
  choice.value = { action, ids };
  isOpen.value = true;
}
async function confirm() {
  const target = choice.value;
  if (!isOpen.value || !target || isPending.value || props.disabled) return;
  // AI modified: preserve the confirmation scope and never replay successful or newly selected rows.
  const action = currentAction.value;
  const ids = confirmedIds.value;
  const identity = runtime.identity.value;
  if (!identity || !action || !ids.length || isInvalidResult.value || hasConflict.value) return;
  const operationId = createClientId();
  const generation = runtime.generation.value;
  // AI modified: persist before dispatch so closing the tab cannot make an ambiguous write retryable.
  if (
    !runtime.operations.add({
      operationId,
      accountId: identity.accountId,
      resource: resource.value,
      action: action.id,
      target: operationId,
      batchIds: [...ids],
      status: 'pending',
      verificationAttempted: false,
    })
  ) {
    error.value = t('query.registerFailed');
    return;
  }
  const settle = async (unknownIds: readonly (string | number)[]) => {
    if (!unknownIds.length) {
      runtime.operations.remove(operationId);
      return false;
    }
    runtime.operations.update(operationId, { status: 'unknown', batchIds: [...unknownIds] });
    return verifyBatch(operationId, action, unknownIds);
  };
  isPending.value = true;
  error.value = '';
  try {
    const outcome = await action.execute(ids);
    if (generation !== runtime.generation.value) return;
    if (outcome?.failures.length) {
      const submitted = new Set(ids);
      if (!outcome.failures.every(({ id }) => submitted.delete(id))) {
        await settle(ids);
        if (!mounted) return;
        isInvalidResult.value = true;
        error.value = t('table.batch.invalidResult');
        return;
      }
      const ambiguous = outcome.failures.filter((failure) => failure.unknown).map(({ id }) => id);
      await settle(ambiguous);
      if (!mounted) return;
      failures.value = outcome.failures;
      succeeded.value += submitted.size;
      emit('partial', [...submitted]);
      return;
    }
    runtime.operations.remove(operationId);
    if (!mounted) return;
    isOpen.value = false;
    emit('completed', ids, action.label);
  } catch (cause) {
    if (generation !== runtime.generation.value) return;
    const rejected =
      isDefiniteRejection(cause) || (cause instanceof ApiError && cause.kind === 'not-executed');
    if (await settle(rejected ? [] : ids)) {
      if (mounted) isOpen.value = false;
      return;
    }
    if (mounted)
      error.value = cause instanceof Error ? cause.message : t('table.batch.actionFailed');
  } finally {
    if (mounted) isPending.value = false;
  }
}
</script>

<template>
  <div
    v-if="selected.length"
    data-slot="table-selection-bar"
    class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/15 bg-accent/70 px-3 py-1.5"
  >
    <div class="flex min-h-8 items-center gap-2">
      <p role="status" class="text-xs font-medium text-accent-foreground">
        {{ t('table.batch.selectedCount', { count: selected.length })
        }}<span class="sr-only md:not-sr-only">{{
          t('table.batch.scopeSuffix', {
            scope: paginated ? t('table.batch.scopeCurrentPage') : t('table.batch.scopeLoadedRows'),
          })
        }}</span>
      </p>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        :aria-label="t('table.batch.clearSelection')"
        class="h-7 gap-1 px-2 text-xs text-accent-foreground hover:bg-primary/10 hover:text-accent-foreground"
        :disabled="disabled || isPending"
        @click="emit('clear')"
      >
        <X class="size-3.5 md:hidden" aria-hidden="true" />
        <span class="hidden md:inline">{{ t('table.batch.clearSelection') }}</span>
      </Button>
    </div>
    <div v-if="allActions.length" class="flex flex-wrap items-center gap-1.5">
      <Button
        v-for="action in inlineActions"
        :key="action.id"
        type="button"
        size="sm"
        :variant="action.variant === 'destructive' ? 'destructive' : 'outline'"
        class="h-8 text-xs"
        :disabled="!isActionEnabled(action)"
        @click="choose(action)"
      >
        {{ action.label }}
      </Button>
      <Popover v-if="overflowActions.length" v-model:open="isMoreOpen">
        <PopoverTrigger as-child>
          <Button
            type="button"
            size="sm"
            variant="outline"
            class="h-8 gap-1 text-xs"
            :disabled="disabled"
            :aria-label="t('table.batch.moreActionsLabel')"
          >
            <MoreHorizontal class="size-3.5" aria-hidden="true" />
            <span>{{ t('common.more') }}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          class="w-44 p-1"
          :collision-padding="8"
          :aria-label="t('table.batch.moreActionsLabel')"
        >
          <Button
            v-for="action in overflowActions"
            :key="action.id"
            type="button"
            variant="ghost"
            size="sm"
            class="w-full justify-start px-2.5 text-xs"
            :class="
              action.variant === 'destructive' &&
              'text-destructive hover:bg-destructive/10 hover:text-destructive'
            "
            :disabled="!isActionEnabled(action)"
            @click="choose(action)"
          >
            {{ action.label }}
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  </div>
  <Dialog :open="isOpen" @update:open="setDialogOpen">
    <DialogContent :show-close-button="false" @close-auto-focus="!isOpen && (choice = undefined)">
      <DialogHeader>
        <DialogTitle>{{
          choice
            ? t('table.batch.confirmTitle', { label: choice.action.label })
            : t('table.batch.defaultTitle')
        }}</DialogTitle>
        <DialogDescription v-if="choice && failures.length" role="status">
          {{ t('table.batch.partial', { succeeded, failed: failures.length }) }}
        </DialogDescription>
        <DialogDescription v-else-if="choice">
          {{
            t('table.batch.confirmDescription', {
              count: choice.ids.length,
              label: choice.action.label,
            })
          }}
        </DialogDescription>
      </DialogHeader>
      <ul
        v-if="failures.length"
        class="max-h-[35dvh] space-y-2 overflow-auto text-sm wrap-anywhere"
      >
        <li v-for="failure in failures" :key="failure.id">
          <strong>{{ failure.id }}</strong> · {{ failure.message }}
        </li>
      </ul>
      <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
      <p
        v-else-if="isOpen && !isPending && !confirmedIds.length"
        role="alert"
        class="text-sm text-destructive"
      >
        {{ t('table.rowActions.unavailable') }}
      </p>
      <div v-for="op in unresolved" :key="op.operationId" class="space-y-2 text-sm">
        <p role="alert" class="max-h-28 overflow-auto wrap-anywhere text-destructive">
          {{ t('table.batch.unknown') }} {{ op.batchIds?.join(', ') }}
        </p>
        <Button
          type="button"
          v-if="currentAction?.verify"
          variant="outline"
          size="sm"
          :disabled="isPending"
          @click="recheck(op.operationId)"
        >
          {{ t('table.batch.checked') }}
        </Button>
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          :disabled="isPending"
          @click="setDialogOpen(false)"
          >{{ t('common.cancel') }}</Button
        >
        <Button
          v-if="choice"
          type="button"
          :variant="choice.action.variant === 'destructive' ? 'destructive' : 'default'"
          :disabled="
            isPending || disabled || isInvalidResult || hasConflict || !confirmedIds.length
          "
          @click="confirm"
        >
          {{
            isPending
              ? t('table.batch.pending')
              : failures.length
                ? t('table.batch.retry', { count: confirmedIds.length })
                : t('table.batch.confirmAction', { label: choice.action.label })
          }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
