<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from 'cn';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <th
    data-slot="table-head"
    :class="
      cn(
        'text-muted-foreground h-9 border-r border-border px-3.5 text-left align-middle text-xs font-medium whitespace-nowrap [&:has([role=checkbox])]:px-0 [&:has([role=checkbox])]:text-center',
        props.class,
      )
    "
  >
    <slot />
  </th>
</template>
