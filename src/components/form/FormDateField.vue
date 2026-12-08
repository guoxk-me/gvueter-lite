<script setup lang="ts">
// AI modified: formal Date and DateRange control for SchemaForm backed by shadcn-vue Popover and Calendar.
import { useFieldFocus } from './use-field-focus';
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';

import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { RangeCalendar, type DateRange } from '@/components/ui/range-calendar';
import { Calendar } from '@/components/ui/calendar';

import {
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
import { useAppI18n } from '@/locales';
import type { DateRangePreset, FieldContext } from './types';

const { t, locale } = useAppI18n();

const defaultPresets = computed<readonly DateRangePreset[]>(() => [
  {
    label: t('form.date.last7Days'),
    resolve: (currentDay) => ({ start: currentDay.subtract({ days: 6 }), end: currentDay }),
  },
  {
    label: t('form.date.last30Days'),
    resolve: (currentDay) => ({ start: currentDay.subtract({ days: 29 }), end: currentDay }),
  },
  {
    label: t('form.date.thisMonth'),
    resolve: (currentDay) => ({ start: startOfMonth(currentDay), end: endOfMonth(currentDay) }),
  },
]);

const props = withDefaults(
  defineProps<{
    context: FieldContext<string | null>;
    label: string;
    range?: boolean;
    nullable?: boolean;
    placeholder?: string;
    startPlaceholder?: string;
    endPlaceholder?: string;
    defaultMonth?: string;
    presets?: boolean | readonly DateRangePreset[];
    clearLabel?: string;
  }>(),
  {
    // AI modified: distinguish omitted nullable from an explicit false when clearing.
    nullable: undefined,
    range: false,
    presets: true,
  },
);

const initialWasNull = props.context.value === null;
const useNullEmpty = computed(() => props.nullable ?? initialWasNull);
const stringValue = computed(() => props.context.value ?? '');

const resolvedPlaceholder = computed(() => props.placeholder ?? t('form.date.placeholder'));
const resolvedStartPlaceholder = computed(
  () => props.startPlaceholder ?? t('form.date.startPlaceholder'),
);
const resolvedEndPlaceholder = computed(
  () => props.endPlaceholder ?? t('form.date.endPlaceholder'),
);
const resolvedClearLabel = computed(() => props.clearLabel ?? t('form.date.clear'));

const root = useTemplateRef<HTMLElement>('root');
const isOpen = shallowRef(false);
const { onFocusOut, afterPickerClose } = useFieldFocus(root, () => props.context.blur(), isOpen);
const dateParts = computed(() => stringValue.value.split(' 至 '));
const localizedDisplayTitle = computed(() => {
  if (!stringValue.value) return undefined;
  if (!props.range) return stringValue.value;
  const [start, end] = dateParts.value;
  return start && end ? `${start}${t('form.date.rangeSeparator')}${end}` : stringValue.value;
});
let shouldRestoreFocus = false;
const selectedDate = shallowRef<DateValue>();
// AI modified: short landscape screens keep one month so every date remains reachable.
const canShowTwoMonths = useMediaQuery('(min-width: 768px) and (min-height: 480px)');
const selectedPeriod = shallowRef<DateRange>({
  start: undefined,
  end: undefined,
});

function readCalendarDate(text?: string) {
  if (!text) return undefined;
  try {
    return parseDate(text);
  } catch {
    return undefined;
  }
}

function resolveFallbackMonth(): DateValue {
  return readCalendarDate(props.defaultMonth) ?? today(getLocalTimeZone());
}

const calendarPlaceholder = shallowRef<DateValue>(resolveFallbackMonth());

const activePresets = computed<readonly DateRangePreset[]>(() => {
  if (!props.range || props.presets === false) return [];
  return props.presets === true ? defaultPresets.value : props.presets;
});

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);

// AI modified: incomplete ranges belong to the popup draft; Escape never changes the form's filter.
watch(isOpen, (open) => {
  if (!open) return;
  shouldRestoreFocus = false;
  const [start, end] = stringValue.value.split(' 至 ');
  selectedDate.value = readCalendarDate(start);
  selectedPeriod.value = { start: readCalendarDate(start), end: readCalendarDate(end) };
  calendarPlaceholder.value = selectedDate.value ?? resolveFallbackMonth();
});

// AI modified: repeated open/close during the exit animation must still return keyboard focus after an explicit action.
function closeDatePicker() {
  shouldRestoreFocus = true;
  isOpen.value = false;
}

function restoreDateFocus(event: Event) {
  afterPickerClose();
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

function emptyValue(): string | null {
  return !props.range && useNullEmpty.value ? null : '';
}

function chooseDate(date: DateValue | undefined) {
  props.context.update(date?.toString() ?? emptyValue());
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
function choosePreset(preset: DateRangePreset) {
  const currentDay = today(getLocalTimeZone());
  choosePeriod(preset.resolve(currentDay));
}

function clearDate() {
  props.context.update(emptyValue());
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
  <div
    ref="root"
    @focusout="onFocusOut"
    class="min-w-0"
    :data-filter-kind="range ? 'date-range' : 'date'"
  >
    <Popover v-model:open="isOpen">
      <PopoverTrigger as-child>
        <Button
          :id="context.inputId"
          data-date-trigger
          type="button"
          variant="field"
          class="w-full min-w-0 justify-between gap-1"
          :disabled="isDisabled"
          :title="localizedDisplayTitle"
          :aria-invalid="Boolean(context.errors.length)"
          :aria-describedby="
            [context.descriptionId, context.errors.length ? context.errorId : '']
              .filter(Boolean)
              .join(' ') || undefined
          "
        >
          <!-- AI modified: equal date columns and a quiet text separator keep the range aligned with form fields. -->
          <span
            :class="
              cn(
                'min-w-0 flex-1 tabular-nums',
                range && 'grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-0.5',
                !stringValue && 'text-muted-foreground',
              )
            "
          >
            <template v-if="range">
              <span data-date-part class="min-w-0 truncate text-left">{{
                dateParts[0] || resolvedStartPlaceholder
              }}</span>
              <span data-date-separator class="text-xs text-muted-foreground">{{
                t('form.date.rangeSeparator')
              }}</span>
              <span data-date-part class="min-w-0 truncate text-left">{{
                dateParts[1] || resolvedEndPlaceholder
              }}</span>
            </template>
            <span v-else class="block truncate text-left">{{
              stringValue || resolvedPlaceholder
            }}</span>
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
          v-if="activePresets.length"
          class="flex flex-wrap gap-1 border-b p-2"
          role="group"
          :aria-label="t('form.date.presetsLabel')"
        >
          <Button
            v-for="preset in activePresets"
            :key="preset.label"
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-11 md:min-h-8"
            @click="choosePreset(preset)"
            >{{ preset.label }}</Button
          >
        </div>
        <RangeCalendar
          v-if="range"
          :model-value="selectedPeriod"
          @update:model-value="choosePeriod"
          v-model:placeholder="calendarPlaceholder"
          :locale="locale"
          :calendar-label="label"
          :week-starts-on="1"
          :number-of-months="canShowTwoMonths ? 2 : 1"
          fixed-weeks
        />
        <Calendar
          v-else
          :model-value="selectedDate"
          v-model:placeholder="calendarPlaceholder"
          :locale="locale"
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
            :disabled="!stringValue"
            @click="clearDate"
            >{{ resolvedClearLabel }}</Button
          >
          <span v-if="range" role="status" class="text-xs text-muted-foreground">{{
            selectedPeriod.start && !selectedPeriod.end
              ? t('form.date.selectEndDate')
              : t('form.date.selectDateRange')
          }}</span>
        </div>
      </PopoverContent>
    </Popover>
  </div>
</template>
