<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, useTemplateRef } from 'vue';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAppI18n } from '@/locales';
import { cascaderLevels } from './cascader';
import type { CascaderFieldProps, FieldContext, SelectOptionValue } from './types';

const props = defineProps<
  CascaderFieldProps<SelectOptionValue> & {
    label: string;
    context: FieldContext<readonly string[] | readonly number[]>;
  }
>();
const { t } = useAppI18n();
const root = useTemplateRef<HTMLElement>('root');
const levels = computed(() => cascaderLevels(props.nodes, props.context.value));
const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
function choose(level: number, selected: unknown) {
  const node = levels.value[level]?.options.find((option) => option.value === selected);
  if (!node || node.disabled || isDisabled.value) return;
  // AI modified: changing a parent discards all selections belonging to the previous branch.
  const path = [...props.context.value.slice(0, level), node.value];
  if (path.every((key) => typeof key === 'string') || path.every((key) => typeof key === 'number'))
    props.context.update(path);
}
onMounted(() =>
  props.context.registerFocus(() =>
    root.value?.querySelector<HTMLElement>('[role=combobox]')?.focus(),
  ),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>
<template>
  <div ref="root" class="flex flex-wrap gap-2" data-filter-kind="cascader">
    <Select
      v-for="(level, index) in levels"
      :key="index"
      :model-value="level.selected?.value ?? null"
      :disabled="isDisabled || !level.options.length"
      @update:model-value="choose(index, $event)"
      @update:open="
        (open) => {
          if (!open) context.blur();
        }
      "
    >
      <SelectTrigger
        :id="index === 0 ? context.inputId : context.inputId + '-' + index"
        class="min-w-28 flex-1 max-md:min-h-11"
        :aria-label="label + ' · ' + t('form.cascader.level', { level: index + 1 })"
        :aria-invalid="!!context.errors.length"
        :aria-describedby="
          [context.descriptionId, context.errors.length && context.errorId]
            .filter(Boolean)
            .join(' ') || undefined
        "
      >
        <SelectValue :placeholder="t('form.cascader.level', { level: index + 1 })" />
      </SelectTrigger>
      <SelectContent position="popper" :collision-padding="8">
        <SelectItem
          v-for="node in level.options"
          :key="node.value"
          :value="node.value"
          :disabled="node.disabled"
          >{{ node.label }}</SelectItem
        >
      </SelectContent>
    </Select>
    <Button
      v-if="context.value.length && !isDisabled"
      variant="ghost"
      size="sm"
      type="button"
      @click="context.update([])"
      >{{ t('form.select.clear') }}</Button
    >
  </div>
</template>
