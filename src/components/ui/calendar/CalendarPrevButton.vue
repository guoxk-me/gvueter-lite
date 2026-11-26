<script lang="ts" setup>
import type { CalendarPrevProps } from 'reka-ui';

import type { HTMLAttributes } from 'vue';
import { ChevronLeftIcon } from '@lucide/vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { CalendarPrev, useForwardProps } from 'reka-ui';
import { buttonVariants } from '@/components/ui/button';
import { useAppI18n } from '@/locales';

const { t } = useAppI18n();
const props = defineProps<CalendarPrevProps & { class?: HTMLAttributes['class'] }>();

const delegatedProps = reactiveOmit(props, 'class');

const forwardedProps = useForwardProps(delegatedProps);
</script>

<template>
  <CalendarPrev
    :aria-label="t('calendar.prevMonth')"
    data-slot="calendar-prev-button"
    :class="
      cn(
        buttonVariants({ variant: 'ghost' }),
        'pointer-events-auto size-11 md:size-8 bg-transparent p-0 text-muted-foreground',
        props.class,
      )
    "
    v-bind="forwardedProps"
  >
    <slot>
      <ChevronLeftIcon class="cn-rtl-flip size-4" />
    </slot>
  </CalendarPrev>
</template>
