<script setup lang="ts">
// AI modified: formal DateTime control combining Calendar and TimeField using pure calendar/time arithmetic.
import { useFieldFocus } from './use-field-focus';
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import {
  getLocalTimeZone,
  now,
  parseDate,
  parseTime,
  Time,
  today,
  type DateValue,
} from '@internationalized/date';
import { CalendarClock } from '@lucide/vue';

import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TimeField } from '@/components/ui/time-field';
import { useAppI18n } from '@/locales';
import type { FieldContext } from './types';

const { t, locale } = useAppI18n();

const props = withDefaults(
  defineProps<{
    context: FieldContext<string | null>;
    label: string;
    granularity?: 'minute' | 'second';
    hourCycle?: 12 | 24;
    nullable?: boolean;
    showNow?: boolean;
    placeholder?: string;
    clearLabel?: string;
    triggerLabel?: string;
  }>(),
  {
    // AI modified: distinguish omitted nullable from an explicit false when clearing.
    nullable: undefined,
    granularity: 'minute',
    hourCycle: 24,
    showNow: true,
  },
);

const root = useTemplateRef<HTMLElement>('root');
const isOpen = shallowRef(false);
const { onFocusOut, afterPickerClose } = useFieldFocus(root, () => props.context.blur(), isOpen);
const initialWasNull = props.context.value === null;
const useNullEmpty = computed(() => props.nullable ?? initialWasNull);
const resolvedPlaceholder = computed(() => props.placeholder ?? t('form.datetime.placeholder'));
const resolvedClearLabel = computed(() => props.clearLabel ?? t('form.datetime.clear'));
const stringValue = computed(() => props.context.value ?? '');

const isDisabled = computed(
  () => props.context.disabled || props.context.readonly || props.context.isSubmitting,
);
const describedBy = computed(
  () =>
    [props.context.descriptionId, props.context.errors.length ? props.context.errorId : '']
      .filter(Boolean)
      .join(' ') || undefined,
);

const selectedDate = shallowRef<DateValue>();
const selectedTime = shallowRef<Time>(new Time(0, 0, 0));
const calendarPlaceholder = shallowRef<DateValue>(today(getLocalTimeZone()));

function splitDateTime(raw: string): { date?: DateValue; time: Time } {
  const trimmed = raw.trim();
  if (!trimmed) return { date: undefined, time: new Time(0, 0, 0) };
  const [datePart, timePart] = trimmed.split(/[ T]/);
  let date: DateValue | undefined;
  let time = new Time(0, 0, 0);
  if (datePart) {
    try {
      date = parseDate(datePart);
    } catch {
      date = undefined;
    }
  }
  if (timePart) {
    try {
      time = parseTime(timePart);
    } catch {
      time = new Time(0, 0, 0);
    }
  }
  return { date, time };
}

function formatDateTime(date: DateValue, time: Time): string {
  const hh = String(time.hour).padStart(2, '0');
  const mm = String(time.minute).padStart(2, '0');
  const timeStr =
    props.granularity === 'second'
      ? `${hh}:${mm}:${String(time.second).padStart(2, '0')}`
      : `${hh}:${mm}`;
  return `${date.toString()} ${timeStr}`;
}

watch(isOpen, (open) => {
  if (!open) return;
  const parsed = splitDateTime(stringValue.value);
  selectedDate.value = parsed.date;
  selectedTime.value = parsed.time;
  calendarPlaceholder.value = parsed.date ?? today(getLocalTimeZone());
});

function handleDateSelect(date: DateValue | undefined) {
  selectedDate.value = date;
  if (!date) {
    props.context.update(useNullEmpty.value ? null : '');
    return;
  }
  props.context.update(formatDateTime(date, selectedTime.value));
}

function handleTimeSelect(next: unknown) {
  if (!next || typeof next !== 'object' || !('hour' in next)) return;
  const time = next as Time;
  selectedTime.value = time;
  const date = selectedDate.value ?? today(getLocalTimeZone());
  selectedDate.value = date;
  props.context.update(formatDateTime(date, time));
}

function chooseNow() {
  const current = now(getLocalTimeZone());
  const date = parseDate(
    `${current.year}-${String(current.month).padStart(2, '0')}-${String(current.day).padStart(2, '0')}`,
  );
  const time = new Time(current.hour, current.minute, current.second);
  selectedDate.value = date;
  selectedTime.value = time;
  calendarPlaceholder.value = date;
  props.context.update(formatDateTime(date, time));
  isOpen.value = false;
}

function clearValue() {
  selectedDate.value = undefined;
  selectedTime.value = new Time(0, 0, 0);
  props.context.update(useNullEmpty.value ? null : '');
  isOpen.value = false;
}

onMounted(() =>
  props.context.registerFocus(() => {
    const trigger = root.value?.querySelector<HTMLButtonElement>('[data-datetime-trigger]');
    trigger?.scrollIntoView?.({ block: 'nearest' });
    trigger?.focus();
  }),
);
onBeforeUnmount(() => props.context.registerFocus(undefined));
</script>

<template>
  <div ref="root" @focusout="onFocusOut" data-slot="field-datetime-wrap" class="min-w-0">
    <Popover v-model:open="isOpen">
      <PopoverTrigger as-child>
        <Button
          :id="context.inputId"
          data-datetime-trigger
          type="button"
          variant="field"
          class="w-full min-w-0 justify-between gap-1.5"
          :disabled="isDisabled"
          :title="stringValue || undefined"
          :aria-label="triggerLabel"
          :aria-invalid="Boolean(context.errors.length)"
          :aria-describedby="describedBy"
        >
          <span
            class="min-w-0 flex-1 truncate text-left tabular-nums"
            :class="!stringValue && 'text-muted-foreground'"
          >
            {{ stringValue || resolvedPlaceholder }}
          </span>
          <CalendarClock class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        @close-auto-focus="afterPickerClose"
        data-datetime-popup
        align="start"
        :collision-padding="8"
        :aria-label="label"
        class="shell-theme shell-popover max-h-[var(--reka-popover-content-available-height)] w-auto max-w-[calc(100vw-16px)] gap-0 overflow-y-auto p-0"
      >
        <Calendar
          :model-value="selectedDate"
          v-model:placeholder="calendarPlaceholder"
          :locale="locale"
          :calendar-label="label"
          :week-starts-on="1"
          fixed-weeks
          @update:model-value="handleDateSelect"
        />
        <div class="flex items-center gap-2 border-t px-3 py-2">
          <span class="shrink-0 text-xs text-muted-foreground">{{
            t('form.datetime.timeLabel')
          }}</span>
          <TimeField
            :model-value="selectedTime"
            :granularity="granularity"
            :hour-cycle="hourCycle"
            :locale="locale"
            class="w-32"
            @update:model-value="handleTimeSelect"
          />
        </div>
        <div class="flex items-center justify-between gap-2 border-t bg-popover p-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            class="min-h-11 md:min-h-8"
            :disabled="!stringValue"
            @click="clearValue"
          >
            {{ resolvedClearLabel }}
          </Button>
          <div class="flex items-center gap-1">
            <Button
              v-if="showNow"
              type="button"
              variant="ghost"
              size="sm"
              class="min-h-11 md:min-h-8"
              @click="chooseNow"
            >
              {{ t('form.datetime.now') }}
            </Button>
            <Button type="button" size="sm" class="min-h-11 md:min-h-8" @click="isOpen = false">
              {{ t('common.done') }}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  </div>
</template>
