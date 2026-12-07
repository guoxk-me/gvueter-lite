<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, onMounted, onBeforeUnmount, watch } from 'vue';
import type { FieldContext } from '@/components/form/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { useAppI18n } from '@/locales';
import { getNextCronDate } from '@/utils/job-cron';
import { formatDateTime } from '@/utils';
const props = defineProps<{ field: FieldContext<string> }>();
const root = useTemplateRef<HTMLElement>('root');
onMounted(() => props.field.registerFocus(() => root.value?.querySelector('input')?.focus()));
onBeforeUnmount(() => props.field.registerFocus(undefined));
const { t, locale } = useAppI18n();
const label = (key: string) => t('pages.system.jobs.' + key);
const presets = [
  ['daily', '0 3 * * *'],
  ['six', '0 */6 * * *'],
  ['hourly', '0 * * * *'],
] as const;
const custom = shallowRef(!presets.some(([, s]) => s === props.field.value));
let isInternalEdit = false;
watch(
  () => props.field.value,
  (nextValue) => {
    if (isInternalEdit) {
      isInternalEdit = false;
      return;
    }
    custom.value = !presets.some(([, s]) => s === nextValue);
  },
);
const preset = computed(() =>
  custom.value ? 'custom' : (presets.find(([, s]) => s === props.field.value)?.[0] ?? 'custom'),
);
function select(k: unknown) {
  custom.value = k === 'custom';
  const selected = presets.find(([name]) => name === k);
  if (selected) updateExpression(selected[1]);
}
function updateExpression(expression: string) {
  isInternalEdit = true;
  props.field.update(expression);
  // AI modified: validate with the live preview so leaving the input cannot move the Save button mid-click.
  props.field.blur();
}
const preview = computed(() => {
  try {
    return formatDateTime(getNextCronDate(props.field.value), locale.value);
  } catch {
    return label('invalid');
  }
});
</script>
<template>
  <div ref="root" class="grid gap-2">
    <Select :model-value="preset" :disabled="field.disabled" @update:model-value="select">
      <SelectTrigger :aria-label="label('preset')">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem v-for="[name] in presets" :key="name" :value="name">{{
          label(name)
        }}</SelectItem>
        <SelectItem value="custom">{{ label('custom') }}</SelectItem>
      </SelectContent>
    </Select>
    <Input
      :id="field.inputId"
      :model-value="field.value"
      :disabled="field.disabled"
      :aria-invalid="!!field.errors.length"
      :aria-describedby="field.errors.length ? field.errorId : field.descriptionId"
      @update:model-value="
        (v) => {
          custom = true;
          updateExpression(String(v));
        }
      "
      @blur="field.blur"
    />
    <span class="text-xs text-muted-foreground">{{ label('next') }} · {{ preview }}</span>
  </div>
</template>
