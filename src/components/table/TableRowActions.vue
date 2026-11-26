<script setup lang="ts">
import { computed, onScopeDispose, shallowRef } from 'vue';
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

const pendingConfirm = shallowRef<TableRowAction | null>(null);
const isRunning = shallowRef(false);
const error = shallowRef('');
let mounted = true;
onScopeDispose(() => {
  mounted = false;
});

function actionAriaLabel(action: TableRowAction) {
  return props.rowLabel ? `${action.label} ${props.rowLabel}` : action.label;
}

function runAction(action: TableRowAction) {
  if (action.disabled || isRunning.value) return;
  if (action.confirm) {
    error.value = '';
    pendingConfirm.value = action;
    return;
  }
  const result = action.onClick();
  if (result && typeof (result as Promise<unknown>).then === 'function') {
    isRunning.value = true;
    void Promise.resolve(result).finally(() => {
      if (mounted) isRunning.value = false;
    });
  }
}

function closeConfirm() {
  if (isRunning.value) return;
  pendingConfirm.value = null;
  error.value = '';
}

async function confirmAction() {
  const action = pendingConfirm.value;
  if (!action || isRunning.value) return;
  isRunning.value = true;
  error.value = '';
  try {
    await action.onClick();
    if (mounted) {
      pendingConfirm.value = null;
    }
  } catch (cause) {
    if (mounted)
      error.value = cause instanceof Error ? cause.message : t('table.rowActions.actionFailed');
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
      v-if="hasConfirmableActions"
      :open="Boolean(pendingConfirm)"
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
        </AlertDialogHeader>
        <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
        <AlertDialogFooter>
          <Button type="button" variant="outline" :disabled="isRunning" @click="closeConfirm">
            {{ t('common.cancel') }}
          </Button>
          <Button
            type="button"
            :variant="pendingConfirm?.variant === 'destructive' ? 'destructive' : 'default'"
            :disabled="isRunning"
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
