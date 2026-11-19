<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';

import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { RangeCalendar, type DateRange } from '@/components/ui/range-calendar';
import { Calendar } from '@/components/ui/calendar';

import {
  CalendarDate,
  parseDate,
  today,
  getLocalTimeZone,
  startOfMonth,
  endOfMonth,
  type DateValue,
} from '@internationalized/date';
import { useMediaQuery } from '@vueuse/core';
import { CalendarDays } from '@lucide/vue';
import { cn } from 'cn';
import type { FieldContext } from '@/components/form/types';
const props = defineProps<{ context: FieldContext<string>; label: string; range?: boolean }>();
const root = useTemplateRef<HTMLElement>('root');
const isOpen = shallowRef(false);
const dateParts = computed(() => props.context.value.split(' 至 '));
let shouldRestoreFocus = false;
const selectedDate = shallowRef<DateValue>();
// AI modified: short landscape screens keep one month so every date remains reachable.
const canShowTwoMonths = useMediaQuery('(min-width: 768px) and (min-height: 480px)');
const selectedPeriod = shallowRef<DateRange>({
  start: undefined,
  end: undefined,
});
const placeholder = shallowRef<DateValue>(new CalendarDate(2026, 11, 17));
const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
function readCalendarDate(text?: string) {
  if (!text) return undefined;
  try {
    return parseDate(text);
  } catch {
    return undefined;
  }
}
// AI modified: incomplete ranges belong to the popup draft; Escape never changes the form's filter.
watch(isOpen, (open) => {
  if (!open) return;
  shouldRestoreFocus = false;
  const [start, end] = props.context.value.split(' 至 ');
  selectedDate.value = readCalendarDate(start);
  selectedPeriod.value = { start: readCalendarDate(start), end: readCalendarDate(end) };
  placeholder.value = selectedDate.value ?? new CalendarDate(2026, 11, 17);
});
// AI modified: repeated open/close during the exit animation must still return keyboard focus after an explicit action.
function closeDatePicker() {
  shouldRestoreFocus = true;
  isOpen.value = false;
}
function restoreDateFocus(event: Event) {
  if (!shouldRestoreFocus) return;
  event.preventDefault();
  shouldRestoreFocus = false;
  // Preserve focus when the user already moved to another control during dismissal.
  if (
    document.activeElement !== document.body &&
    !document.activeElement?.closest('[data-date-popup]')
  )
    return;
  root.value?.querySelector<HTMLButtonElement>('[data-date-trigger]')?.focus();
}
function chooseDate(date: DateValue | undefined) {
  props.context.update(date?.toString() ?? '');
  closeDatePicker();
}
// AI modified: a complete range updates the form draft and closes; partial ranges stay local.
function choosePeriod(period: DateRange) {
  selectedPeriod.value = period;
  const { start, end } = period;
  if (!start || !end || start.compare(end) > 0) return;
  props.context.update(`${start.toString()} 至 ${end.toString()}`);
  closeDatePicker();
}
// AI modified: shortcuts use calendar arithmetic and include today, without timezone conversion.
function choosePreset(preset: 'week' | 'month' | 'current-month') {
  const currentDay = today(getLocalTimeZone());
  choosePeriod(
    preset === 'current-month'
      ? { start: startOfMonth(currentDay), end: endOfMonth(currentDay) }
      : { start: currentDay.subtract({ days: preset === 'week' ? 6 : 29 }), end: currentDay },
  );
}
function clearDate() {
  props.context.update('');
  closeDatePicker();
}
onMounted(() =>
  props.context.registerFocus(() =>
    root.value?.querySelector<HTMLButtonElement>('[data-date-trigger]')?.focus(),
  ),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>
<template>
  <div ref="root" class="min-w-0" :data-filter-kind="range ? 'date-range' : 'date'">
    <Popover v-model:open="isOpen">
      <PopoverTrigger as-child>
        <Button
          :id="context.inputId"
          data-date-trigger
          type="button"
          variant="field"
          class="w-full min-w-0 justify-between gap-2"
          :disabled="isDisabled"
          :title="context.value || undefined"
          :aria-invalid="Boolean(context.errors.length)"
          :aria-describedby="context.descriptionId || undefined"
          @blur="context.blur"
        >
          <!-- AI modified: equal date columns and a quiet text separator keep the range aligned with form fields. -->
          <span
            :class="
              cn(
                'min-w-0 flex-1 tabular-nums',
                range && 'grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5',
                !context.value && 'text-muted-foreground',
              )
            "
          >
            <template v-if="range">
              <span data-date-part class="min-w-0 truncate text-left">{{
                dateParts[0] || '开始日期'
              }}</span>
              <span data-date-separator class="text-muted-foreground">{{ ' 至 ' }}</span>
              <span data-date-part class="min-w-0 truncate text-left">{{
                dateParts[1] || '结束日期'
              }}</span>
            </template>
            <span v-else class="block truncate text-left">{{ context.value || '选择日期' }}</span>
          </span>
          <CalendarDays class="text-muted-foreground" data-icon="inline-end" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <!-- AI modified: portalled calendars reuse the shell theme and motion instead of losing inherited tokens. -->
      <PopoverContent
        data-date-popup
        @close-auto-focus="restoreDateFocus"
        @escape-key-down="closeDatePicker"
        align="start"
        :collision-padding="8"
        :aria-label="label"
        class="shell-theme shell-popover w-auto max-w-[calc(100vw-16px)] max-h-[var(--reka-popover-content-available-height)] overflow-y-auto p-0 gap-0"
      >
        <div
          v-if="range"
          class="flex flex-wrap gap-1 border-b p-2"
          role="group"
          aria-label="快捷日期范围"
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-11 md:min-h-8"
            @click="choosePreset('week')"
            >最近 7 天</Button
          >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-11 md:min-h-8"
            @click="choosePreset('month')"
            >最近 30 天</Button
          >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-11 md:min-h-8"
            @click="choosePreset('current-month')"
            >本月</Button
          >
        </div>
        <RangeCalendar
          v-if="range"
          :model-value="selectedPeriod"
          @update:model-value="choosePeriod"
          v-model:placeholder="placeholder"
          locale="zh-CN"
          :calendar-label="label"
          :week-starts-on="1"
          :number-of-months="canShowTwoMonths ? 2 : 1"
          fixed-weeks
        />
        <Calendar
          v-else
          :model-value="selectedDate"
          v-model:placeholder="placeholder"
          locale="zh-CN"
          :calendar-label="label"
          :week-starts-on="1"
          fixed-weeks
          @update:model-value="chooseDate"
        />
        <div class="sticky bottom-0 flex items-center gap-2 border-t bg-popover p-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="mr-auto min-h-11 md:min-h-8"
            @click="clearDate"
            >清空日期</Button
          >
          <span v-if="range" role="status" class="text-xs text-muted-foreground">{{
            selectedPeriod.start && !selectedPeriod.end ? '选择结束日期' : '选择起止日期'
          }}</span>
        </div>
      </PopoverContent>
    </Popover>
  </div>
</template>
