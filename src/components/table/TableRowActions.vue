<script setup lang="ts">
import { computed, onScopeDispose, shallowRef, watch } from 'vue';
import { LoaderCircle } from '@lucide/vue';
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
const emit = defineEmits<{ confirmClosed: [actionId: string] }>();

const visibleActions = computed(() => props.actions.filter((action) => action.visible !== false));
const hasConfirmableActions = computed(() =>
  visibleActions.value.some((action) => Boolean(action.confirm)),
);

// AI modified: keep the presentation stable during dismissal, but authorize clicks against the latest action.
const confirmOpen = shallowRef(false);
const confirmSnapshot = shallowRef<TableRowAction | null>(null);
const pendingConfirm = computed(() =>
  props.actions.find((action) => action.id === confirmSnapshot.value?.id),
);
watch(pendingConfirm, (action) => {
  if (confirmOpen.value && action) confirmSnapshot.value = action;
});
// AI modified: lock the row while identifying the one action that owns the pending feedback.
const runningId = shallowRef<string>();
const isRunning = computed(() => runningId.value !== undefined);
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
    confirmSnapshot.value = action;
    confirmOpen.value = true;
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
  runningId.value = action.id;
  try {
    await result;
  } catch (cause) {
    // AI modified: surface async failures instead of leaking an unhandled rejection.
    if (mounted) toast.error(failureMessage(cause));
  } finally {
    if (mounted) runningId.value = undefined;
  }
}

function closeConfirm() {
  if (isRunning.value) return;
  confirmOpen.value = false;
}

function handleConfirmClosed() {
  if (confirmOpen.value) return;
  const closedId = confirmSnapshot.value?.id;
  confirmSnapshot.value = null;
  if (closedId) emit('confirmClosed', closedId);
}

async function confirmAction() {
  if (!confirmOpen.value || isRunning.value) return;
  const action = pendingConfirm.value;
  // AI modified: a background refresh may hide or disable the action while the dialog is open.
  if (!isAvailable(action)) {
    error.value = t('table.rowActions.unavailable');
    return;
  }
  runningId.value = action.id;
  error.value = '';
  try {
    await action.onClick();
    if (mounted) confirmOpen.value = false;
  } catch (cause) {
    if (mounted) error.value = failureMessage(cause);
  } finally {
    if (mounted) runningId.value = undefined;
  }
}
</script>

<template>
  <!-- AI modified: wrap actions within their column so buttons cannot extend the table scroll range. -->
  <div data-slot="table-row-actions" class="inline-flex max-w-full flex-wrap items-center gap-0.5">
    <Button
      v-for="action in visibleActions"
      :key="action.id"
      type="button"
      variant="ghost"
      size="sm"
      class="relative h-auto min-h-8 max-w-full px-2 text-xs whitespace-normal wrap-anywhere"
      :class="
        action.variant === 'destructive' &&
        'text-destructive hover:bg-destructive/10 hover:text-destructive'
      "
      :disabled="action.disabled || isRunning"
      :aria-busy="runningId === action.id"
      :aria-label="actionAriaLabel(action)"
      @click="runAction(action)"
    >
      <span :class="runningId === action.id && 'invisible'">{{ action.label }}</span>
      <LoaderCircle
        v-if="runningId === action.id"
        aria-hidden="true"
        class="absolute size-4 animate-spin motion-reduce:animate-none"
      />
    </Button>
    <AlertDialog
      v-if="hasConfirmableActions || confirmSnapshot"
      :open="confirmOpen"
      @update:open="
        (open) => {
          if (!open) closeConfirm();
        }
      "
    >
      <AlertDialogContent @close-auto-focus="handleConfirmClosed">
        <AlertDialogHeader>
          <AlertDialogTitle>{{ confirmSnapshot?.confirm?.title }}</AlertDialogTitle>
          <AlertDialogDescription v-if="confirmSnapshot?.confirm?.description">
            {{ confirmSnapshot.confirm.description }}
          </AlertDialogDescription>
          <AlertDialogDescription v-else class="sr-only">
            {{ confirmSnapshot?.confirm?.title }}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p
          v-if="confirmOpen && (error || (!isRunning && !isAvailable(pendingConfirm)))"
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
            :variant="confirmSnapshot?.variant === 'destructive' ? 'destructive' : 'default'"
            :disabled="isRunning || !isAvailable(pendingConfirm)"
            @click="confirmAction"
          >
            {{
              isRunning
                ? t('table.rowActions.pending')
                : (confirmSnapshot?.confirm?.confirmLabel ??
                  t('table.rowActions.confirmAction', { label: confirmSnapshot?.label ?? '' }))
            }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
