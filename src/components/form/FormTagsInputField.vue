<script setup lang="ts">
// AI modified: formal TagsInput control for SchemaForm backed by shadcn-vue TagsInput.
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { X } from '@lucide/vue';

import { Button } from '@/components/ui/button';
import {
  TagsInput,
  TagsInputInput,
  TagsInputItem,
  TagsInputItemDelete,
  TagsInputItemText,
} from '@/components/ui/tags-input';
import { useAppI18n } from '@/locales';
import type { FieldContext } from './types';

const { t } = useAppI18n();

const props = withDefaults(
  defineProps<{
    context: FieldContext<readonly string[]>;
    placeholder?: string;
    max?: number;
    maxTagLength?: number;
    duplicate?: boolean;
    addOnBlur?: boolean;
    clearable?: boolean;
  }>(),
  {
    duplicate: false,
    addOnBlur: false,
    clearable: false,
  },
);

const root = useTemplateRef<HTMLElement>('root');

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const resolvedPlaceholder = computed(() => props.placeholder ?? t('form.tagsInput.placeholder'));
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

function handleUpdate(next: unknown) {
  if (!Array.isArray(next)) return;
  const cleaned: string[] = [];
  for (const raw of next) {
    const text = String(raw).trim();
    if (!text) continue;
    if (props.maxTagLength !== undefined && text.length > props.maxTagLength) continue;
    if (!props.duplicate && cleaned.includes(text)) continue;
    if (props.max !== undefined && cleaned.length >= props.max) break;
    cleaned.push(text);
  }
  props.context.update(cleaned);
}

function clearTags() {
  props.context.update([]);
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
  <div ref="root" data-slot="field-tags-input-wrap" class="flex min-w-0 items-start gap-1">
    <TagsInput
      :model-value="[...context.value]"
      :max="max"
      :duplicate="duplicate"
      :add-on-blur="addOnBlur"
      :disabled="isDisabled"
      :aria-invalid="Boolean(context.errors.length)"
      :aria-describedby="describedBy"
      class="min-w-0 flex-1"
      @update:model-value="handleUpdate"
    >
      <TagsInputItem v-for="(tag, index) in context.value" :key="`${index}-${tag}`" :value="tag">
        <TagsInputItemText />
        <TagsInputItemDelete
          v-if="!isDisabled"
          :aria-label="t('form.tagsInput.removeLabel', { tag })"
        />
      </TagsInputItem>
      <TagsInputInput
        :id="context.inputId"
        :placeholder="max !== undefined && context.value.length >= max ? '' : resolvedPlaceholder"
        :maxlength="maxTagLength"
        @blur="context.blur"
      />
    </TagsInput>
    <Button
      v-if="clearable && context.value.length > 0 && !isDisabled"
      type="button"
      variant="ghost"
      size="icon"
      data-slot="field-clear"
      class="mt-1 size-6 shrink-0 rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
      :aria-label="t('form.tagsInput.clearLabel')"
      @click="clearTags"
    >
      <X class="size-3.5" aria-hidden="true" />
    </Button>
  </div>
</template>
