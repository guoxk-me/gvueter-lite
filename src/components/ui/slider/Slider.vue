<script setup lang="ts">
import type { SliderRootEmits, SliderRootProps } from 'reka-ui';
import type { HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { SliderRange, SliderRoot, SliderThumb, SliderTrack, useForwardPropsEmits } from 'reka-ui';

// AI modified: the keyboard-focusable thumb owns the accessible name for labeled crop controls.
const props = defineProps<
  SliderRootProps & { class?: HTMLAttributes['class']; thumbLabel?: string }
>();
const emits = defineEmits<SliderRootEmits>();

const delegatedProps = reactiveOmit(props, 'class', 'thumbLabel');
const forwarded = useForwardPropsEmits(delegatedProps, emits);
</script>

<template>
  <SliderRoot
    v-slot="{ modelValue }"
    data-slot="slider"
    v-bind="forwarded"
    :class="
      cn(
        'relative flex w-full touch-none items-center select-none data-disabled:opacity-50',
        props.class,
      )
    "
  >
    <SliderTrack
      data-slot="slider-track"
      class="bg-secondary relative h-1.5 w-full grow overflow-hidden rounded-full"
    >
      <SliderRange data-slot="slider-range" class="bg-primary absolute h-full" />
    </SliderTrack>
    <SliderThumb
      v-for="(_, index) in modelValue ?? [0]"
      :key="index"
      data-slot="slider-thumb"
      :aria-label="thumbLabel"
      class="border-primary bg-background ring-ring/50 block size-4 shrink-0 rounded-full border-2 shadow-xs transition-[color,box-shadow] hover:ring-4 focus-visible:ring-4 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
    />
  </SliderRoot>
</template>
