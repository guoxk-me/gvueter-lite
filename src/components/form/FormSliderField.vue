<script setup lang="ts">
// AI modified: formal Slider control for SchemaForm backed by shadcn-vue Slider.
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { Slider } from '@/components/ui/slider';
import type { FieldContext } from './types';

const props = withDefaults(
  defineProps<{
    context: FieldContext<number | null>;
    min?: number;
    max?: number;
    step?: number;
    showValue?: boolean;
    unit?: string;
  }>(),
  {
    min: 0,
    max: 100,
    step: 1,
    showValue: true,
    unit: '',
  },
);

const root = useTemplateRef<HTMLElement>('root');

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

const currentValue = computed(() => props.context.value ?? props.min);

function handleUpdate(next: number[] | undefined) {
  if (!next || next.length === 0) return;
  const value = next[0];
  if (typeof value === 'number' && Number.isFinite(value)) {
    props.context.update(value);
  }
}

onMounted(() =>
  props.context.registerFocus(() => {
    const thumb = root.value?.querySelector<HTMLElement>('[role="slider"]');
    thumb?.scrollIntoView?.({ block: 'nearest' });
    thumb?.focus();
  }),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>

<template>
  <div ref="root" data-slot="field-slider-wrap" class="flex min-w-0 items-center gap-3 py-1">
    <Slider
      :id="context.inputId"
      :model-value="[currentValue]"
      :min="min"
      :max="max"
      :step="step"
      :disabled="isDisabled"
      :aria-invalid="Boolean(context.errors.length)"
      :aria-describedby="describedBy"
      class="flex-1"
      @update:model-value="handleUpdate"
      @value-commit="context.blur"
    />
    <span
      v-if="showValue"
      data-slot="slider-value"
      class="w-14 shrink-0 text-right text-xs font-medium tabular-nums text-muted-foreground"
    >
      {{ currentValue }}{{ unit }}
    </span>
  </div>
</template>
