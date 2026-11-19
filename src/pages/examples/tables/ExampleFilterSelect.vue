<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';

import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';

import type { FieldContext } from '@/components/form/types';
const props = defineProps<{
  context: FieldContext<string>;
  choices: readonly string[];
  multiple?: boolean;
}>();
const root = useTemplateRef<HTMLElement>('root');
// AI modified: use the styled Select popup and restore schema-form focus to its visible trigger.
const allChoice = '__all__';
// AI modified: multi-select query text stays readable in condition summaries and has stable option ordering.
const selectedChoices = computed(() =>
  props.context.value ? props.context.value.split('、') : [],
);
function chooseChoices(next: unknown) {
  if (props.multiple && Array.isArray(next))
    props.context.update(props.choices.filter((choice) => next.includes(choice)).join('、'));
  else if (typeof next === 'string') props.context.update(next === allChoice ? '' : next);
}
onMounted(() =>
  props.context.registerFocus(() =>
    root.value?.querySelector<HTMLButtonElement>('[role="combobox"]')?.focus(),
  ),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>
<template>
  <div ref="root" class="min-w-0">
    <Select
      :model-value="multiple ? selectedChoices : context.value || allChoice"
      :multiple="multiple"
      :disabled="context.disabled || context.readonly || context.isSubmitting"
      @update:model-value="chooseChoices"
    >
      <SelectTrigger
        :id="context.inputId"
        class="w-full min-w-0"
        :aria-invalid="Boolean(context.errors.length)"
        :aria-describedby="
          [context.descriptionId, context.errors.length ? context.errorId : '']
            .filter(Boolean)
            .join(' ') || undefined
        "
        @blur="context.blur"
        ><SelectValue v-if="!multiple" placeholder="全部" /><span
          v-if="multiple"
          class="truncate"
          >{{ context.value || '全部（可多选）' }}</span
        ></SelectTrigger
      >
      <SelectContent position="popper" :collision-padding="8">
        <SelectGroup>
          <SelectItem v-if="!multiple" :value="allChoice">全部</SelectItem>
          <SelectItem v-for="choice in choices" :key="choice" :value="choice">{{
            choice
          }}</SelectItem>
        </SelectGroup>
        <Button
          v-if="multiple"
          type="button"
          variant="ghost"
          class="w-full min-h-11 md:min-h-8"
          @click="context.update('')"
          >清空选择</Button
        >
      </SelectContent>
    </Select>
  </div>
</template>
