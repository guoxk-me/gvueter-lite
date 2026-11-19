<script lang="ts" setup>
import type { RangeCalendarRootEmits, RangeCalendarRootProps } from 'reka-ui';
import type { HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { RangeCalendarRoot, useDateFormatter, useForwardPropsEmits } from 'reka-ui';
import { toDate } from 'reka-ui/date';
import {
  RangeCalendarCell,
  RangeCalendarCellTrigger,
  RangeCalendarGrid,
  RangeCalendarGridBody,
  RangeCalendarGridHead,
  RangeCalendarGridRow,
  RangeCalendarHeadCell,
  RangeCalendarHeader,
  RangeCalendarHeading,
  RangeCalendarNextButton,
  RangeCalendarPrevButton,
} from '.';

const props = defineProps<RangeCalendarRootProps & { class?: HTMLAttributes['class'] }>();

const emits = defineEmits<RangeCalendarRootEmits>();

const delegatedProps = reactiveOmit(props, 'class');

const forwarded = useForwardPropsEmits(delegatedProps, emits);
const dateFormatter = useDateFormatter(props.locale ?? 'en');
</script>

<template>
  <RangeCalendarRoot
    v-slot="{ grid, weekDays }"
    data-slot="range-calendar"
    :class="cn('p-3', props.class)"
    v-bind="forwarded"
  >
    <RangeCalendarHeader v-if="grid.length === 1">
      <RangeCalendarPrevButton />
      <RangeCalendarHeading />
      <RangeCalendarNextButton />
    </RangeCalendarHeader>
    <!-- AI modified: one accessible range heading plus a visible heading per month avoids ambiguous dual calendars. -->
    <RangeCalendarHeading v-else class="sr-only" />

    <div class="flex flex-col gap-4 sm:flex-row" :class="grid.length === 1 && 'mt-2'">
      <div
        v-for="(month, monthIndex) in grid"
        :key="month.value.toString()"
        :class="monthIndex > 0 && 'sm:border-l sm:pl-4'"
      >
        <RangeCalendarHeader v-if="grid.length > 1" class="mb-2 grid grid-cols-[2rem_1fr_2rem]">
          <RangeCalendarPrevButton v-if="monthIndex === 0" />
          <span
            data-slot="range-calendar-month-label"
            class="col-start-2 text-center text-sm font-medium"
            >{{
              dateFormatter.custom(toDate(month.value), { year: 'numeric', month: 'long' })
            }}</span
          >
          <RangeCalendarNextButton v-if="monthIndex === grid.length - 1" />
        </RangeCalendarHeader>
        <RangeCalendarGrid>
          <RangeCalendarGridHead>
            <RangeCalendarGridRow>
              <RangeCalendarHeadCell v-for="day in weekDays" :key="day">
                {{ day }}
              </RangeCalendarHeadCell>
            </RangeCalendarGridRow>
          </RangeCalendarGridHead>
          <RangeCalendarGridBody>
            <RangeCalendarGridRow
              v-for="(weekDates, index) in month.rows"
              :key="index"
              class="w-full"
            >
              <RangeCalendarCell
                v-for="weekDate in weekDates"
                :key="weekDate.toString()"
                :date="weekDate"
              >
                <RangeCalendarCellTrigger :day="weekDate" :month="month.value" />
              </RangeCalendarCell>
            </RangeCalendarGridRow>
          </RangeCalendarGridBody>
        </RangeCalendarGrid>
      </div>
    </div>
  </RangeCalendarRoot>
</template>
