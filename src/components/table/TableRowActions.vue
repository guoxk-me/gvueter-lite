<script setup lang="ts">
import { computed, onScopeDispose, shallowRef } from 'vue';
import { toast } from 'vue-sonner';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAppI18n } from '@/locales';
import type { TableRowAction } from './types';

const { t } = useAppI18n();

const props = defineProps<{
  actions: readonly TableRowAction[];
  rowLabel?: string;
}>();

const visibleActions = computed(() => props.actions.filter((action) => action.visible !== false));
const hasConfirmableActions = computed(() =>
  visibleActions.value.some((action) => Boolean(action.confirm)),
);

// AI modified: keep only the action ID; confirmation re-reads the latest definition before writing.
const pendingId = shallowRef<string | null>(null);
const pendingConfirm = computed(
  () => props.actions.find((action) => action.id === pendingId.value) ?? null,
);
const isRunning = shallowRef(false);
const error = shallowRef('');
let mounted = true;
onScopeDispose(() => {
  mounted = false;
});

function actionAriaLabel(action: TableRowAction) {
  return props.rowLabel ? `${action.label} ${props.rowLabel}` : action.label;
}
function isAvailable(action: TableRowAction | null | undefined): action is TableRowAction {
  return Boolean(action && action.visible !== false && !action.disabled);
}
function failureMessage(cause: unknown) {
  return cause instanceof Error && cause.message
    ? cause.message
    : t('table.rowActions.actionFailed');
}

async function runAction(action: TableRowAction) {
  if (!isAvailable(action) || isRunning.value) return;
  if (action.confirm) {
    error.value = '';
    pendingId.value = action.id;
    return;
  }
  let result: void | Promise<void>;
  try {
    result = action.onClick();
  } catch (cause) {
    toast.error(failureMessage(cause));
    return;
  }
  if (!result || typeof result.then !== 'function') return;
  isRunning.value = true;
  try {
    await result;
  } catch (cause) {
    // AI modified: surface async failures instead of leaking an unhandled rejection.
    if (mounted) toast.error(failureMessage(cause));
  } finally {
    if (mounted) isRunning.value = false;
  }
}

function closeConfirm() {
  if (isRunning.value) return;
  pendingId.value = null;
  error.value = '';
}

async function confirmAction() {
  if (!pendingId.value || isRunning.value) return;
  const action = props.actions.find((entry) => entry.id === pendingId.value);
  // AI modified: a background refresh may hide or disable the action while the dialog is open.
  if (!isAvailable(action)) {
    error.value = t('table.rowActions.unavailable');
    return;
  }
  isRunning.value = true;
  error.value = '';
  try {
    await action.onClick();
    if (mounted) pendingId.value = null;
  } catch (cause) {
    if (mounted) error.value = failureMessage(cause);
  } finally {
    if (mounted) isRunning.value = false;
  }
}
</script>

<template>
  <div data-slot="table-row-actions" class="inline-flex items-center gap-0.5 whitespace-nowrap">
    <Button
      v-for="action in visibleActions"
      :key="action.id"
      type="button"
      variant="ghost"
      size="sm"
      class="h-8 px-2 text-xs"
      :class="
        action.variant === 'destructive' &&
        'text-destructive hover:bg-destructive/10 hover:text-destructive'
      "
      :disabled="action.disabled || isRunning"
      :aria-label="actionAriaLabel(action)"
      @click="runAction(action)"
    >
      {{ action.label }}
    </Button>
    <AlertDialog
      v-if="hasConfirmableActions || pendingId"
      :open="Boolean(pendingId)"
      @update:open="
        (open) => {
          if (!open) closeConfirm();
        }
      "
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ pendingConfirm?.confirm?.title }}</AlertDialogTitle>
          <AlertDialogDescription v-if="pendingConfirm?.confirm?.description">
            {{ pendingConfirm.confirm.description }}
          </AlertDialogDescription>
          <AlertDialogDescription v-else class="sr-only">
            {{ pendingConfirm?.confirm?.title }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p
          v-if="error || (!isRunning && !isAvailable(pendingConfirm))"
          role="alert"
          class="text-sm text-destructive"
        >
          {{ error || t('table.rowActions.unavailable') }}
        </p>
        <AlertDialogFooter>
          <Button type="button" variant="outline" :disabled="isRunning" @click="closeConfirm">
            {{ t('common.cancel') }}
          </Button>
          <Button
            type="button"
            :variant="pendingConfirm?.variant === 'destructive' ? 'destructive' : 'default'"
            :disabled="isRunning || !isAvailable(pendingConfirm)"
            @click="confirmAction"
          >
            {{
              isRunning
                ? t('table.rowActions.pending')
                : (pendingConfirm?.confirm?.confirmLabel ??
                  t('table.rowActions.confirmAction', { label: pendingConfirm?.label ?? '' }))
            }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
