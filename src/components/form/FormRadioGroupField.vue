<script setup lang="ts">
// AI modified: formal RadioGroup control preserving exact string/number values and supporting card/horizontal layouts.
import { useFieldFocus } from './use-field-focus';
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { cn } from 'cn';

import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { encodeSelectKey } from './use-select-options';
import type { ChoiceOption, FieldContext, SelectOptionValue } from './types';

const props = withDefaults(
  defineProps<{
    context: FieldContext<string | number | null>;
    options: readonly ChoiceOption<SelectOptionValue>[];
    orientation?: 'horizontal' | 'vertical';
    variant?: 'default' | 'card';
    nullable?: boolean;
  }>(),
  {
    orientation: 'horizontal',
    variant: 'default',
  },
);

const root = useTemplateRef<HTMLElement>('root');
const { onFocusOut } = useFieldFocus(root, () => props.context.blur());

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

const normalizedOptions = computed(() =>
  props.options.map((option) => {
    if (typeof option === 'string') {
      return {
        key: encodeSelectKey(option),
        label: option,
        value: option as SelectOptionValue,
        description: undefined as string | undefined,
        disabled: false,
      };
    }
    return {
      key: encodeSelectKey(option.value),
      label: option.label,
      value: option.value,
      description: option.description,
      disabled: Boolean(option.disabled),
    };
  }),
);

const optionByKey = computed(
  () => new Map(normalizedOptions.value.map((option) => [option.key, option])),
);

const modelKey = computed(() => {
  const current = props.context.value;
  if (current === null || current === '') return '';
  return encodeSelectKey(current);
});

function handleUpdate(next: unknown) {
  if (typeof next !== 'string') return;
  const found = optionByKey.value.get(next);
  if (found) props.context.update(found.value);
}

onMounted(() =>
  props.context.registerFocus(() => {
    const target = root.value?.querySelector<HTMLElement>('[role="radio"]');
    target?.scrollIntoView?.({ block: 'nearest' });
    target?.focus();
  }),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>

<template>
  <div ref="root" @focusout="onFocusOut" data-slot="field-radio-group-wrap" class="min-w-0">
    <RadioGroup
      :id="context.inputId"
      :model-value="modelKey"
      :orientation="orientation"
      :disabled="isDisabled"
      :aria-invalid="Boolean(context.errors.length)"
      :aria-describedby="describedBy"
      :class="
        cn(
          variant === 'card'
            ? orientation === 'horizontal'
              ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
              : 'grid grid-cols-1 gap-2'
            : orientation === 'horizontal'
              ? 'flex flex-wrap items-center gap-x-4 gap-y-2'
              : 'flex flex-col gap-2',
        )
      "
      @update:model-value="handleUpdate"
    >
      <div
        v-for="option in normalizedOptions"
        :key="option.key"
        :data-checked="modelKey === option.key ? 'true' : undefined"
        :class="
          cn(
            'flex items-start gap-2',
            variant === 'card' &&
              'rounded-lg border border-border/80 bg-card/60 p-3 transition-colors hover:bg-secondary/50 data-[checked=true]:border-primary data-[checked=true]:bg-primary/5',
          )
        "
      >
        <RadioGroupItem
          :id="`${context.inputId}-${option.key}`"
          :value="option.key"
          :disabled="isDisabled || option.disabled"
          class="mt-0.5"
        />
        <div class="grid min-w-0 gap-0.5 leading-snug">
          <Label
            :for="`${context.inputId}-${option.key}`"
            class="cursor-pointer text-sm font-normal text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
          >
            {{ option.label }}
          </Label>
          <p v-if="option.description" class="text-xs text-muted-foreground">
            {{ option.description }}
          </p>
        </div>
      </div>
    </RadioGroup>
  </div>
</template>
