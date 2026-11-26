<script lang="ts" setup>
import type { RangeCalendarPrevProps } from 'reka-ui';

import type { HTMLAttributes } from 'vue';
import { ChevronLeftIcon } from '@lucide/vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { RangeCalendarPrev, useForwardProps } from 'reka-ui';
import { buttonVariants } from '@/components/ui/button';
import { useAppI18n } from '@/locales';

const { t } = useAppI18n();
const props = defineProps<RangeCalendarPrevProps & { class?: HTMLAttributes['class'] }>();

const delegatedProps = reactiveOmit(props, 'class');

const forwardedProps = useForwardProps(delegatedProps);
</script>

<template>
  <RangeCalendarPrev
    :aria-label="t('calendar.prevMonth')"
    data-slot="range-calendar-prev-button"
    :class="
      cn(
        buttonVariants({ variant: 'ghost' }),
        'size-11 md:size-8 bg-transparent p-0 text-muted-foreground',
        props.class,
      )
    "
    v-bind="forwardedProps"
  >
    <slot>
      <ChevronLeftIcon class="size-4" />
    </slot>
  </RangeCalendarPrev>
</template>
