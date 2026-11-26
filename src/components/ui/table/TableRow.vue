<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from 'cn';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <tr
    data-slot="table-row"
    :class="
      cn(
        'hover:bg-muted/55 data-[state=selected]:bg-accent border-b border-border/55 transition-colors has-aria-expanded:bg-muted/55',
        props.class,
      )
    "
  >
    <slot />
  </tr>
</template>
