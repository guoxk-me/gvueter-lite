<script setup lang="ts">
// AI modified: formal NumberRange control for SchemaForm backed by shadcn-vue Input and Button.
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { X } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppI18n } from '@/locales';
import type { FieldContext, NumberRangeValue } from './types';

const { t } = useAppI18n();

const props = defineProps<{
  context: FieldContext<NumberRangeValue>;
  label: string;
  minPlaceholder?: string;
  maxPlaceholder?: string;
  min?: number;
  max?: number;
  step?: number;
  prefix?: string;
  suffix?: string;
}>();

const root = useTemplateRef<HTMLElement>('root');
const minText = shallowRef(formatNumber(props.context.value.min));
const maxText = shallowRef(formatNumber(props.context.value.max));
const minPending = shallowRef(false);
const maxPending = shallowRef(false);

const resolvedMinPlaceholder = computed(
  () => props.minPlaceholder ?? t('form.numberRange.minPlaceholder'),
);
const resolvedMaxPlaceholder = computed(
  () => props.maxPlaceholder ?? t('form.numberRange.maxPlaceholder'),
);
const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const hasValue = computed(
  () =>
    props.context.value.min !== null ||
    props.context.value.max !== null ||
    minText.value.length > 0 ||
    maxText.value.length > 0,
);
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

function formatNumber(value: number | null): string {
  return value === null ? '' : String(value);
}

function parseDraft(raw: string): {
  kind: 'empty' | 'partial' | 'valid' | 'invalid';
  value?: number;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty' };
  if (trimmed === '-' || trimmed === '.' || trimmed === '-.' || /^-?\d+\.$/.test(trimmed)) {
    return { kind: 'partial' };
  }
  if (!/^-?\d+(?:\.\d+)?$/.test(trimmed)) return { kind: 'invalid' };
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return { kind: 'invalid' };
  return { kind: 'valid', value: parsed };
}

function syncPendingFlag() {
  props.context.setDraftPending(minPending.value || maxPending.value);
}

watch(
  () => [props.context.value.min, props.context.value.max] as const,
  ([nextMin, nextMax]) => {
    const parsedMin = parseDraft(minText.value);
    if (
      parsedMin.kind !== 'partial' &&
      (parsedMin.kind === 'valid' ? parsedMin.value : null) !== nextMin
    ) {
      minText.value = formatNumber(nextMin);
      minPending.value = false;
    }
    const parsedMax = parseDraft(maxText.value);
    if (
      parsedMax.kind !== 'partial' &&
      (parsedMax.kind === 'valid' ? parsedMax.value : null) !== nextMax
    ) {
      maxText.value = formatNumber(nextMax);
      maxPending.value = false;
    }
    syncPendingFlag();
  },
);

function handleInput(bound: 'min' | 'max', nextRaw: string) {
  if (bound === 'min') minText.value = nextRaw;
  else maxText.value = nextRaw;

  const parsed = parseDraft(nextRaw);
  if (parsed.kind === 'empty') {
    if (bound === 'min') minPending.value = false;
    else maxPending.value = false;
    syncPendingFlag();
    props.context.update({
      min: bound === 'min' ? null : props.context.value.min,
      max: bound === 'max' ? null : props.context.value.max,
    });
    return;
  }
  if (parsed.kind === 'valid' && parsed.value !== undefined) {
    if (bound === 'min') minPending.value = false;
    else maxPending.value = false;
    syncPendingFlag();
    props.context.update({
      min: bound === 'min' ? parsed.value : props.context.value.min,
      max: bound === 'max' ? parsed.value : props.context.value.max,
    });
    return;
  }
  if (bound === 'min') minPending.value = true;
  else maxPending.value = true;
  syncPendingFlag();
}

function handleBlur(bound: 'min' | 'max') {
  const currentText = bound === 'min' ? minText.value : maxText.value;
  const parsed = parseDraft(currentText);
  if (parsed.kind === 'partial' || parsed.kind === 'invalid') {
    if (bound === 'min') {
      minText.value = formatNumber(props.context.value.min);
      minPending.value = false;
    } else {
      maxText.value = formatNumber(props.context.value.max);
      maxPending.value = false;
    }
    syncPendingFlag();
  }
  props.context.blur();
}

function clearRange() {
  minText.value = '';
  maxText.value = '';
  minPending.value = false;
  maxPending.value = false;
  syncPendingFlag();
  props.context.update({ min: null, max: null });
  root.value?.querySelector<HTMLInputElement>('input')?.focus();
}

onMounted(() =>
  props.context.registerFocus(() => root.value?.querySelector<HTMLInputElement>('input')?.focus()),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>

<template>
  <div ref="root" data-filter-kind="number-range" class="flex min-w-0 items-center gap-1">
    <span v-if="prefix" aria-hidden="true" class="shrink-0 text-xs text-muted-foreground">{{
      prefix
    }}</span>
    <Input
      :id="context.inputId"
      data-range-bound="min"
      type="text"
      inputmode="decimal"
      :model-value="minText"
      :placeholder="resolvedMinPlaceholder"
      :disabled="context.disabled"
      :readonly="context.readonly"
      :aria-invalid="Boolean(context.errors.length)"
      :aria-describedby="describedBy"
      class="min-w-0 flex-1 tabular-nums"
      @update:model-value="(next) => handleInput('min', String(next))"
      @blur="handleBlur('min')"
    />
    <span aria-hidden="true" class="shrink-0 text-xs text-muted-foreground">{{
      t('form.numberRange.separator')
    }}</span>
    <Input
      data-range-bound="max"
      type="text"
      inputmode="decimal"
      :model-value="maxText"
      :placeholder="resolvedMaxPlaceholder"
      :disabled="context.disabled"
      :readonly="context.readonly"
      :aria-label="`${label} ${resolvedMaxPlaceholder}`"
      :aria-invalid="Boolean(context.errors.length)"
      :aria-describedby="describedBy"
      class="min-w-0 flex-1 tabular-nums"
      @update:model-value="(next) => handleInput('max', String(next))"
      @blur="handleBlur('max')"
    />
    <span v-if="suffix" aria-hidden="true" class="shrink-0 text-xs text-muted-foreground">{{
      suffix
    }}</span>
    <Button
      v-if="hasValue && !isDisabled"
      type="button"
      variant="ghost"
      size="icon"
      data-slot="field-clear"
      class="size-6 shrink-0 rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
      :aria-label="t('form.numberRange.clearLabel')"
      @click="clearRange"
    >
      <X class="size-3.5" aria-hidden="true" />
    </Button>
  </div>
</template>
