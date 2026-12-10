<script setup lang="ts">
// AI modified: formal Time control using @internationalized/date Time without timezone drift.
import { useFieldFocus } from './use-field-focus';
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { parseTime, type Time } from '@internationalized/date';
import { X } from '@lucide/vue';

import { Button } from '@/components/ui/button';
import { TimeField } from '@/components/ui/time-field';
import { useAppI18n } from '@/locales';
import type { FieldContext } from './types';

const { t, locale } = useAppI18n();

const props = withDefaults(
  defineProps<{
    context: FieldContext<string | null>;
    granularity?: 'minute' | 'second';
    hourCycle?: 12 | 24;
    nullable?: boolean;
    clearLabel?: string;
  }>(),
  {
    // AI modified: distinguish omitted nullable from an explicit false when clearing.
    nullable: undefined,
    granularity: 'minute',
    hourCycle: 24,
  },
);

const root = useTemplateRef<HTMLElement>('root');
const { onFocusOut } = useFieldFocus(root, () => props.context.blur());
const initialWasNull = props.context.value === null;
const useNullEmpty = computed(() => props.nullable ?? initialWasNull);
const resolvedClearLabel = computed(() => props.clearLabel ?? t('form.time.clear'));

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

const parsedTime = computed<Time | undefined>(() => {
  const raw = props.context.value;
  if (!raw) return undefined;
  try {
    return parseTime(raw);
  } catch {
    return undefined;
  }
});

function formatTime(value: Time): string {
  const hh = String(value.hour).padStart(2, '0');
  const mm = String(value.minute).padStart(2, '0');
  if (props.granularity === 'second') {
    const ss = String(value.second).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return `${hh}:${mm}`;
}

function handleUpdate(next: unknown) {
  if (!next || typeof next !== 'object' || !('hour' in next)) {
    props.context.update(useNullEmpty.value ? null : '');
    return;
  }
  props.context.update(formatTime(next as Time));
}

function clearTime() {
  props.context.update(useNullEmpty.value ? null : '');
  root.value?.querySelector<HTMLElement>('[contenteditable="true"]')?.focus();
}

onMounted(() =>
  props.context.registerFocus(() => {
    const segment = root.value?.querySelector<HTMLElement>('[contenteditable="true"]');
    segment?.scrollIntoView?.({ block: 'nearest' });
    segment?.focus();
  }),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>

<template>
  <div
    ref="root"
    @focusout="onFocusOut"
    data-slot="field-time-wrap"
    class="flex min-w-0 items-center gap-1"
  >
    <TimeField
      :id="context.inputId"
      :model-value="parsedTime"
      :granularity="granularity"
      :hour-cycle="hourCycle"
      :locale="locale"
      :disabled="context.disabled || context.isSubmitting"
      :readonly="context.readonly"
      :aria-labelledby="`${context.inputId}-label`"
      :aria-invalid="Boolean(context.errors.length)"
      :aria-describedby="describedBy"
      class="flex-1"
      @update:model-value="handleUpdate"
    />
    <Button
      v-if="context.value && !isDisabled"
      type="button"
      variant="ghost"
      size="icon"
      data-slot="field-clear"
      class="size-6 shrink-0 rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
      :aria-label="resolvedClearLabel"
      @click="clearTime"
    >
      <X class="size-3.5" aria-hidden="true" />
    </Button>
  </div>
</template>
