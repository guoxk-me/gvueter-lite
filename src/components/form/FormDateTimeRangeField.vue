<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { useAppI18n } from '@/locales';
import FormDateTimeField from './FormDateTimeField.vue';
import type { DateTimeRangeValue, DateTimeFieldProps, FieldContext } from './types';

const props = withDefaults(
  defineProps<
    Omit<DateTimeFieldProps, 'nullable' | 'placeholder'> & {
      context: FieldContext<DateTimeRangeValue>;
      label: string;
    }
  >(),
  { showNow: true, granularity: 'second' },
);
const { t } = useAppI18n();
const root = useTemplateRef<HTMLElement>('root');
const endpoints = ['start', 'end'] as const;
function endpointContext(key: keyof DateTimeRangeValue): FieldContext<string | null> {
  // AI modified: both endpoints belong to one form field and share its validation and focus target.
  return {
    ...props.context,
    value: props.context.value[key],
    inputId: key === 'start' ? props.context.inputId : props.context.inputId + '-end',
    update: (value) => props.context.update({ ...props.context.value, [key]: value }),
    registerFocus: () => {},
  };
}
onMounted(() =>
  props.context.registerFocus(() =>
    root.value?.querySelector<HTMLElement>('[data-datetime-trigger]')?.focus(),
  ),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>
<template>
  <div ref="root" class="grid min-w-0 gap-2 sm:grid-cols-2" data-filter-kind="datetime-range">
    <div v-for="key in endpoints" :key="key" class="min-w-0">
      <FormDateTimeField
        :context="endpointContext(key)"
        nullable
        :granularity="granularity"
        :hour-cycle="hourCycle"
        :show-now="showNow"
        :clear-label="clearLabel"
        :trigger-label="label + ' · ' + t('form.datetime.' + key)"
        :label="label + ' · ' + t('form.datetime.' + key)"
        :placeholder="t('form.datetime.' + key)"
      />
    </div>
  </div>
</template>
