<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from 'cn';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <td
    data-slot="table-cell"
    :class="
      cn(
        'px-3.5 py-2.5 align-middle whitespace-nowrap [&:has([role=checkbox])]:px-0 [&:has([role=checkbox])]:text-center',
        props.class,
      )
    "
  >
    <slot />
  </td>
</template>
