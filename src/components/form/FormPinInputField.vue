<script setup lang="ts">
// AI modified: formal PinInput / OTP control for SchemaForm backed by shadcn-vue PinInput.
import { useFieldFocus } from './use-field-focus';
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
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

// AI modified: keep each slot in place and keep the model reference stable during validation.
const slots = shallowRef(props.context.value.slice(0, props.length).split(''));
watch(
  [() => props.context.value, () => props.context.draftPending, () => props.length],
  ([code, isPending], [previousCode]) => {
    if (isPending && code === previousCode) return;
    const next = code.slice(0, props.length);
    if (
      slots.value.length !== next.length ||
      slots.value.some((digit, index) => digit !== next[index])
    ) {
      slots.value = next.split('');
    }
  },
);

function handleUpdate(next: (string | number)[]) {
  if (isDisabled.value) return;
  const digits = Array.from(next.slice(0, props.length), (digit) => String(digit ?? ''));
  while (digits.at(-1) === '') digits.pop();
  if (
    digits.length === slots.value.length &&
    digits.every((digit, index) => digit === slots.value[index])
  )
    return;
  slots.value = digits;
  const hasGap = digits.includes('');
  props.context.setDraftPending(hasGap);
  if (hasGap) return;
  props.context.update(digits.join(''));
  if (digits.length === props.length) props.context.blur();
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
  <div ref="root" @focusout="onFocusOut" data-slot="field-pin-input-wrap" class="min-w-0">
    <PinInput
      :id="context.inputId"
      :model-value="slots"
      :type="type"
      :mask="mask"
      :otp="otp"
      :placeholder="placeholder"
      :disabled="isDisabled"
      @update:model-value="handleUpdate"
    >
      <PinInputGroup>
        <PinInputSlot
          v-for="index in length"
          :key="index"
          :index="index - 1"
          :aria-invalid="Boolean(context.errors.length)"
          :aria-describedby="describedBy"
        />
      </PinInputGroup>
    </PinInput>
  </div>
</template>
