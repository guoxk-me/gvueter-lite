<script setup lang="ts">
import type { TimeFieldRootEmits, TimeFieldRootProps } from 'reka-ui';
import type { HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { TimeFieldInput, TimeFieldRoot, useForwardPropsEmits } from 'reka-ui';

const props = defineProps<TimeFieldRootProps & { class?: HTMLAttributes['class'] }>();
const emits = defineEmits<TimeFieldRootEmits>();

const delegatedProps = reactiveOmit(props, 'class');
const forwarded = useForwardPropsEmits(delegatedProps, emits);
</script>

<template>
  <TimeFieldRoot
    v-slot="{ segments }"
    data-slot="time-field"
    v-bind="forwarded"
    :class="
      cn(
        'dark:bg-input/30 border-transparent bg-secondary/80 hover:bg-secondary focus-within:bg-card focus-within:border-ring focus-within:ring-ring/30 focus-within:ring-3 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-invalid:ring-3 inline-flex h-8 w-full min-w-0 items-center gap-0.5 rounded-lg border px-2.5 text-sm tabular-nums transition-colors data-disabled:cursor-not-allowed data-disabled:opacity-50',
        props.class,
      )
    "
  >
    <!-- AI modified: preserve the focused segment when its displayed value changes. -->
    <template v-for="(item, index) in segments" :key="`${item.part}-${index}`">
      <TimeFieldInput
        v-if="item.part === 'literal'"
        :part="item.part"
        class="px-0.5 text-muted-foreground select-none"
      >
        {{ item.value }}
      </TimeFieldInput>
      <TimeFieldInput
        v-else
        :part="item.part"
        class="rounded px-0.5 py-0.5 text-foreground outline-none focus:bg-primary/15 focus:text-primary data-[placeholder]:text-muted-foreground"
      >
        {{ item.value }}
      </TimeFieldInput>
    </template>
  </TimeFieldRoot>
</template>
