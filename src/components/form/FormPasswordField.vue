<script setup lang="ts">
// AI modified: formal Password control for SchemaForm backed by shadcn-vue Input and Button.
import { useFieldFocus } from './use-field-focus';
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue';
import { Eye, EyeOff } from '@lucide/vue';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppI18n } from '@/locales';
import type { FieldContext } from './types';

const { t } = useAppI18n();

const props = withDefaults(
  defineProps<{
    context: FieldContext<string>;
    placeholder?: string;
    autocomplete?: string;
    maxlength?: number;
    showToggle?: boolean;
  }>(),
  {
    showToggle: true,
  },
);

const root = useTemplateRef<HTMLElement>('root');
const { onFocusOut } = useFieldFocus(root, () => props.context.blur());
const visible = shallowRef(false);

const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

const toggleLabel = computed(() =>
  visible.value ? t('form.password.hide') : t('form.password.show'),
);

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
    data-slot="field-password-wrap"
    class="flex min-w-0 items-center gap-1"
    @focusout="onFocusOut"
  >
    <Input
      :id="context.inputId"
      :type="visible ? 'text' : 'password'"
      :model-value="context.value"
      :placeholder="placeholder"
      :autocomplete="autocomplete"
      :maxlength="maxlength"
      :disabled="context.disabled"
      :readonly="context.readonly"
      :aria-invalid="Boolean(context.errors.length)"
      :aria-describedby="describedBy"
      class="min-w-0 flex-1"
      @update:model-value="(next) => context.update(String(next))"
    />
    <Button
      v-if="showToggle"
      type="button"
      variant="ghost"
      size="icon"
      data-slot="password-toggle"
      class="size-8 shrink-0 text-muted-foreground hover:text-foreground"
      :disabled="context.disabled || context.isSubmitting"
      :aria-label="toggleLabel"
      :aria-pressed="visible"
      @click="visible = !visible"
    >
      <EyeOff v-if="visible" class="size-4" aria-hidden="true" />
      <Eye v-else class="size-4" aria-hidden="true" />
    </Button>
  </div>
</template>
