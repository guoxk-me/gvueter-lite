<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from 'cn';

const props = defineProps<{ class?: HTMLAttributes['class'] }>();
</script>

<template>
  <div
    data-slot="number-field-content"
    :class="
      cn(
        'relative [&>[data-slot=input]]:has-[[data-slot=increment]]:pr-8 [&>[data-slot=input]]:has-[[data-slot=decrement]]:pl-8',
        props.class,
      )
    "
  >
    <slot />
  </div>
</template>
