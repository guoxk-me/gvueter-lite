<script setup lang="ts">
// AI modified: formal CheckboxGroup control preserving exact string[]/number[] arrays with optional select-all.
import { useFieldFocus } from './use-field-focus';
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { cn } from 'cn';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useAppI18n } from '@/locales';
import { encodeSelectKey } from './use-select-options';
import type { ChoiceOption, FieldContext, SelectOptionValue } from './types';

const { t } = useAppI18n();

const props = withDefaults(
  defineProps<{
    context: FieldContext<readonly string[] | readonly number[]>;
    options: readonly ChoiceOption<SelectOptionValue>[];
    orientation?: 'horizontal' | 'vertical';
    showSelectAll?: boolean;
  }>(),
  {
    orientation: 'horizontal',
    showSelectAll: false,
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

const selectedKeySet = computed(() => new Set(props.context.value.map(encodeSelectKey)));

const enabledOptions = computed(() => normalizedOptions.value.filter((option) => !option.disabled));

const allSelected = computed(
  () =>
    enabledOptions.value.length > 0 &&
    enabledOptions.value.every((option) => selectedKeySet.value.has(option.key)),
);

const hasSelectedEnabled = computed(() =>
  enabledOptions.value.some((option) => selectedKeySet.value.has(option.key)),
);

function toggleOption(key: string, checked: boolean) {
  const nextSet = new Set(selectedKeySet.value);
  if (checked) nextSet.add(key);
  else nextSet.delete(key);
  const ordered = normalizedOptions.value
    .filter((option) => nextSet.has(option.key))
    .map((option) => option.value);
  props.context.update(ordered as readonly string[] | readonly number[]);
}

function selectAll() {
  // AI modified: preserve pre-selected disabled options when toggling bulk selection.
  const nextSet = new Set(selectedKeySet.value);
  for (const option of enabledOptions.value) nextSet.add(option.key);
  const ordered = normalizedOptions.value
    .filter((option) => nextSet.has(option.key))
    .map((option) => option.value);
  props.context.update(ordered as readonly string[] | readonly number[]);
}

function clearAll() {
  const preserved = normalizedOptions.value
    .filter((option) => option.disabled && selectedKeySet.value.has(option.key))
    .map((option) => option.value);
  props.context.update(preserved as readonly string[] | readonly number[]);
}

onMounted(() =>
  props.context.registerFocus(() => {
    const target = root.value?.querySelector<HTMLElement>('[role="checkbox"]');
    target?.scrollIntoView?.({ block: 'nearest' });
    target?.focus();
  }),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>

<template>
  <div
    ref="root"
    @focusout="onFocusOut"
    data-slot="field-checkbox-group-wrap"
    class="flex min-w-0 flex-col gap-2"
  >
    <div v-if="showSelectAll && !isDisabled" class="flex items-center gap-1.5">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        class="h-6 px-2 text-xs"
        :disabled="allSelected || !enabledOptions.length"
        @click="selectAll"
      >
        {{ t('form.select.selectAll') }}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        class="h-6 px-2 text-xs"
        :disabled="!hasSelectedEnabled"
        @click="clearAll"
      >
        {{ t('form.select.clear') }}
      </Button>
    </div>
    <div
      :id="context.inputId"
      role="group"
      :aria-labelledby="`${context.inputId}-label`"
      :aria-invalid="Boolean(context.errors.length)"
      :aria-describedby="describedBy"
      :class="
        cn(
          orientation === 'horizontal'
            ? 'flex flex-wrap items-center gap-x-4 gap-y-2'
            : 'flex flex-col gap-2',
        )
      "
    >
      <div v-for="option in normalizedOptions" :key="option.key" class="flex items-start gap-2">
        <Checkbox
          :id="`${context.inputId}-${option.key}`"
          :model-value="selectedKeySet.has(option.key)"
          :disabled="isDisabled || option.disabled"
          class="mt-0.5"
          @update:model-value="(next) => toggleOption(option.key, next === true)"
        />
        <div class="grid min-w-0 gap-0.5 leading-snug">
          <Label
            :for="`${context.inputId}-${option.key}`"
            class="text-sm font-normal text-foreground"
            :class="
              isDisabled || option.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
            "
          >
            {{ option.label }}
          </Label>
          <p v-if="option.description" class="text-xs text-muted-foreground">
            {{ option.description }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
