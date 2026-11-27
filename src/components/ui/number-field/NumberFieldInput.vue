<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from 'cn';
import { NumberFieldInput } from 'reka-ui';

const props = defineProps<{ class?: HTMLAttributes['class'] }>();
</script>

<template>
  <NumberFieldInput
    data-slot="input"
    :class="
      cn(
        'dark:bg-input/30 border-transparent bg-secondary/80 hover:bg-secondary focus-visible:bg-card focus-visible:border-ring focus-visible:ring-ring/30 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 disabled:bg-input/50 dark:disabled:bg-input/80 h-8 w-full min-w-0 rounded-lg border px-2.5 py-1 text-center text-base tabular-nums transition-colors focus-visible:ring-3 aria-invalid:ring-3 md:text-sm outline-none placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
        props.class,
      )
    "
  />
</template>
