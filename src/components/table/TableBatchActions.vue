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
import { useAppI18n } from '@/locales';
import type { TableBatchAction } from './types';

const { t } = useAppI18n();

const props = defineProps<{
  actions?: readonly TableBatchAction<T>[];
  selected: readonly T[];
  paginated: boolean;
  rowId: (row: T) => string | number;
  disabled: boolean;
}>();
const emit = defineEmits<{
  completed: [ids: readonly (string | number)[], label: string];
  clear: [];
}>();
const isMoreOpen = shallowRef(false);
const isOpen = shallowRef(false);
const isPending = shallowRef(false);
const choice = shallowRef<{ action: TableBatchAction<T>; ids: readonly (string | number)[] }>();
const error = shallowRef('');
let mounted = true;
onScopeDispose(() => {
  mounted = false;
});

const allActions = computed(() => props.actions ?? []);
const inlineActions = computed(() => allActions.value.slice(0, 3));
const overflowActions = computed(() => allActions.value.slice(3));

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
  choice.value = { action, ids };
  isOpen.value = true;
}
async function confirm() {
  const target = choice.value;
  if (!isOpen.value || !target || isPending.value || props.disabled) return;
  isPending.value = true;
  error.value = '';
  try {
    await target.action.execute(target.ids);
    if (mounted) {
      isOpen.value = false;
      emit('completed', target.ids, target.action.label);
    }
  } catch (cause) {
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
            scope: paginated
              ? t('table.batch.scopeCurrentPage')
              : t('table.batch.scopeLoadedNodes'),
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
        <DialogDescription v-if="choice">
          {{
            t('table.batch.confirmDescription', {
              count: choice.ids.length,
              label: choice.action.label,
            })
          }}
        </DialogDescription>
      </DialogHeader>
      <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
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
          :disabled="isPending || disabled"
          @click="confirm"
        >
          {{
            isPending
              ? t('table.batch.pending')
              : t('table.batch.confirmAction', { label: choice.action.label })
          }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
