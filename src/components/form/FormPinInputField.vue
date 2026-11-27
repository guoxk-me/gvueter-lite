<script setup lang="ts">
// AI modified: formal PinInput / OTP control for SchemaForm backed by shadcn-vue PinInput.
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { PinInput, PinInputGroup, PinInputSlot } from '@/components/ui/pin-input';
import type { FieldContext } from './types';

const props = withDefaults(
  defineProps<{
    context: FieldContext<string>;
    length?: number;
    type?: 'text' | 'number';
    mask?: boolean;
    otp?: boolean;
    placeholder?: string;
  }>(),
  {
    length: 6,
    type: 'number',
    mask: false,
    otp: false,
    placeholder: '○',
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

const modelArray = computed<string[]>(() => {
  const chars = props.context.value.slice(0, props.length).split('');
  return chars;
});

function handleUpdate(next: (string | number)[]) {
  const joined = next
    .map((item) => (item === undefined || item === null ? '' : String(item)))
    .join('')
    .slice(0, props.length);
  props.context.update(joined);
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
  <div ref="root" data-slot="field-pin-input-wrap" class="min-w-0">
    <PinInput
      :id="context.inputId"
      :model-value="modelArray"
      :type="type"
      :mask="mask"
      :otp="otp"
      :placeholder="placeholder"
      :disabled="isDisabled"
      @update:model-value="handleUpdate"
      @complete="context.blur"
    >
      <PinInputGroup>
        <PinInputSlot
          v-for="index in length"
          :key="index"
          :index="index - 1"
          :aria-invalid="Boolean(context.errors.length)"
          :aria-describedby="describedBy"
          @blur="context.blur"
        />
      </PinInputGroup>
    </PinInput>
  </div>
</template>
