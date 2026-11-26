<script lang="ts" setup>
import type { CalendarNextProps } from 'reka-ui';

import type { HTMLAttributes } from 'vue';
import { ChevronRightIcon } from '@lucide/vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { CalendarNext, useForwardProps } from 'reka-ui';
import { buttonVariants } from '@/components/ui/button';
import { useAppI18n } from '@/locales';

const { t } = useAppI18n();
const props = defineProps<CalendarNextProps & { class?: HTMLAttributes['class'] }>();

const delegatedProps = reactiveOmit(props, 'class');

const forwardedProps = useForwardProps(delegatedProps);
</script>

<template>
  <CalendarNext
    :aria-label="t('calendar.nextMonth')"
    data-slot="calendar-next-button"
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
      <ChevronRightIcon class="cn-rtl-flip size-4" />
    </slot>
  </CalendarNext>
</template>
