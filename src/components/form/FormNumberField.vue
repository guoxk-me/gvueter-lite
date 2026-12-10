<script setup lang="ts">
// AI modified: formal Number stepper input preserving invalid drafts and blocking submission without coercion.
import { useFieldFocus } from './use-field-focus';
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { Minus, Plus, X } from '@lucide/vue';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppI18n } from '@/locales';
import type { FieldContext } from './types';

const { t } = useAppI18n();

const props = withDefaults(
  defineProps<{
    context: FieldContext<number | null>;
    placeholder?: string;
    min?: number;
    max?: number;
    step?: number;
    prefix?: string;
    suffix?: string;
    clearable?: boolean;
    controls?: boolean;
  }>(),
  {
    step: 1,
    clearable: false,
    controls: true,
  },
);

const root = useTemplateRef<HTMLElement>('root');
const draftText = shallowRef(formatNumber(props.context.value));
const isPending = shallowRef(false);

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const hasValue = computed(() => props.context.value !== null || draftText.value.length > 0);
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

const canDecrement = computed(() => {
  if (isDisabled.value) return false;
  if (props.min === undefined || props.context.value === null) return true;
  return props.context.value > props.min;
});

const canIncrement = computed(() => {
  if (isDisabled.value) return false;
  if (props.max === undefined || props.context.value === null) return true;
  return props.context.value < props.max;
});

function formatNumber(value: number | null): string {
  return value === null ? '' : String(value);
}

function parseDraft(raw: string): {
  kind: 'empty' | 'valid' | 'invalid';
  value?: number;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty' };
  if (!/^-?\d+(?:\.\d+)?$/.test(trimmed)) return { kind: 'invalid' };
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return { kind: 'invalid' };
  return { kind: 'valid', value: parsed };
}

function decimalPrecision(value: number): number {
  const text = String(value);
  const dot = text.indexOf('.');
  return dot === -1 ? 0 : text.length - dot - 1;
}

function stepBy(direction: 1 | -1) {
  if (isDisabled.value) return;
  const delta = (Number.isFinite(props.step) && props.step > 0 ? props.step : 1) * direction;
  const parsed = parseDraft(draftText.value);
  const base =
    parsed.kind === 'valid' && parsed.value !== undefined
      ? parsed.value
      : (props.context.value ?? (props.min !== undefined && props.min > 0 ? props.min : 0));
  const precision = Math.max(decimalPrecision(base), decimalPrecision(Math.abs(delta)));
  let next = Number((base + delta).toFixed(precision));
  if (props.min !== undefined && next < props.min) next = props.min;
  if (props.max !== undefined && next > props.max) next = props.max;
  if (!Number.isFinite(next)) return;
  draftText.value = formatNumber(next);
  isPending.value = false;
  props.context.setDraftPending(false);
  props.context.update(next);
}

watch(
  () => [props.context.value, props.context.draftPending] as const,
  ([nextValue, nextDraftPending]) => {
    // External reset or sync cleared the pending draft flag: restore formatted model value.
    if (isPending.value && !nextDraftPending) {
      isPending.value = false;
      draftText.value = formatNumber(nextValue);
      return;
    }
    if (isPending.value) return;
    const parsed = parseDraft(draftText.value);
    const currentNumeric = parsed.kind === 'valid' ? (parsed.value ?? null) : null;
    if (currentNumeric !== nextValue) {
      draftText.value = formatNumber(nextValue);
    }
  },
);

function handleInput(nextRaw: string) {
  draftText.value = nextRaw;
  const parsed = parseDraft(nextRaw);
  if (parsed.kind === 'empty') {
    isPending.value = false;
    props.context.setDraftPending(false);
    props.context.update(null);
    return;
  }
  if (parsed.kind === 'valid' && parsed.value !== undefined) {
    isPending.value = false;
    props.context.setDraftPending(false);
    props.context.update(parsed.value);
    return;
  }
  isPending.value = true;
  props.context.setDraftPending(true);
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    stepBy(1);
  } else if (event.key === 'ArrowDown') {
    event.preventDefault();
    stepBy(-1);
  }
}

const { onFocusOut } = useFieldFocus(root, () => props.context.blur());

function clearValue() {
  draftText.value = '';
  isPending.value = false;
  props.context.setDraftPending(false);
  props.context.update(null);
  root.value?.querySelector<HTMLInputElement>('input')?.focus();
}

onMounted(() =>
  props.context.registerFocus(() => {
    const input = root.value?.querySelector<HTMLInputElement>('input');
    input?.scrollIntoView?.({ block: 'nearest' });
    input?.focus();
  }),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>

<template>
  <div
    ref="root"
    data-slot="field-number-wrap"
    class="flex min-w-0 items-center gap-1"
    @focusout="onFocusOut"
  >
    <span v-if="prefix" aria-hidden="true" class="shrink-0 text-xs text-muted-foreground">{{
      prefix
    }}</span>
    <div class="relative flex min-w-0 flex-1 items-center">
      <Button
        v-if="controls"
        type="button"
        variant="ghost"
        size="icon"
        data-slot="number-decrement"
        class="absolute top-1/2 left-0.5 z-10 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        :disabled="!canDecrement"
        :aria-label="t('form.number.decrement')"
        @click="stepBy(-1)"
      >
        <Minus class="size-3.5" aria-hidden="true" />
      </Button>
      <Input
        :id="context.inputId"
        type="text"
        inputmode="decimal"
        role="spinbutton"
        :aria-valuemin="min"
        :aria-valuemax="max"
        :aria-valuenow="context.value ?? undefined"
        :model-value="draftText"
        :placeholder="placeholder"
        :disabled="context.disabled"
        :readonly="context.readonly"
        :aria-invalid="Boolean(context.errors.length)"
        :aria-describedby="describedBy"
        :class="['min-w-0 flex-1 tabular-nums', controls ? 'px-9 text-center' : '']"
        @update:model-value="(next) => handleInput(String(next))"
        @keydown="handleKeydown"
      />
      <Button
        v-if="controls"
        type="button"
        variant="ghost"
        size="icon"
        data-slot="number-increment"
        class="absolute top-1/2 right-0.5 z-10 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        :disabled="!canIncrement"
        :aria-label="t('form.number.increment')"
        @click="stepBy(1)"
      >
        <Plus class="size-3.5" aria-hidden="true" />
      </Button>
    </div>
    <span v-if="suffix" aria-hidden="true" class="shrink-0 text-xs text-muted-foreground">{{
      suffix
    }}</span>
    <Button
      v-if="clearable && hasValue && !isDisabled"
      type="button"
      variant="ghost"
      size="icon"
      data-slot="field-clear"
      class="size-6 shrink-0 rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
      :aria-label="t('form.number.clearLabel')"
      @click="clearValue"
    >
      <X class="size-3.5" aria-hidden="true" />
    </Button>
  </div>
</template>
