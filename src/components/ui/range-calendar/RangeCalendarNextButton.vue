<script lang="ts" setup>
import type { RangeCalendarNextProps } from 'reka-ui';

import type { HTMLAttributes } from 'vue';
import { ChevronRightIcon } from '@lucide/vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { RangeCalendarNext, useForwardProps } from 'reka-ui';
import { buttonVariants } from '@/components/ui/button';

const props = defineProps<RangeCalendarNextProps & { class?: HTMLAttributes['class'] }>();

const delegatedProps = reactiveOmit(props, 'class');

const forwardedProps = useForwardProps(delegatedProps);
</script>

<template>
  <RangeCalendarNext
    aria-label="下个月"
    data-slot="range-calendar-next-button"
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
      <ChevronRightIcon class="size-4" />
    </slot>
  </RangeCalendarNext>
</template>
