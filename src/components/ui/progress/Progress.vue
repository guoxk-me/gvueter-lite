<script setup lang="ts">
import type { ProgressRootProps } from 'reka-ui';
import { computed, type HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { ProgressIndicator, ProgressRoot } from 'reka-ui';

const props = withDefaults(defineProps<ProgressRootProps & { class?: HTMLAttributes['class'] }>(), {
  modelValue: 0,
});

const delegatedProps = reactiveOmit(props, 'class');
// AI modified: keep the visible bar proportional to the accessible range.
const percent = computed(() => ((props.modelValue ?? 0) * 100) / (props.max ?? 100));
</script>

<template>
  <ProgressRoot
    data-slot="progress"
    v-bind="delegatedProps"
    :class="
      cn(
        'bg-muted h-1 rounded-full relative flex w-full items-center overflow-x-hidden',
        props.class,
      )
    "
  >
    <ProgressIndicator
      data-slot="progress-indicator"
      class="bg-primary size-full flex-1 transition-transform motion-reduce:transition-none"
      :style="{ transform: `translateX(${percent - 100}%)` }"
    />
  </ProgressRoot>
</template>
