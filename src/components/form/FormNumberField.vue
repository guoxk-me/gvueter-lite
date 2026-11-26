<script setup lang="ts">
// AI modified: formal single Number control preserving invalid drafts and blocking submission without coercion.
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { X } from '@lucide/vue';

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
  }>(),
  {
    clearable: false,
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

function handleBlur() {
  props.context.blur();
}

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
  <div ref="root" data-slot="field-number-wrap" class="flex min-w-0 items-center gap-1">
    <span v-if="prefix" aria-hidden="true" class="shrink-0 text-xs text-muted-foreground">{{
      prefix
    }}</span>
    <Input
      :id="context.inputId"
      type="text"
      inputmode="decimal"
      :model-value="draftText"
      :placeholder="placeholder"
      :disabled="context.disabled"
      :readonly="context.readonly"
      :aria-invalid="Boolean(context.errors.length)"
      :aria-describedby="describedBy"
      class="min-w-0 flex-1 tabular-nums"
      @update:model-value="(next) => handleInput(String(next))"
      @blur="handleBlur"
    />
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
