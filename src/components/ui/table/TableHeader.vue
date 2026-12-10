<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from 'cn';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <thead
    data-slot="table-header"
    :class="
      cn(
        '[&_th]:bg-muted [&_tr]:border-0 [&_tr]:hover:bg-transparent [&_tr:first-child_th:first-child]:rounded-tl-lg [&_tr:first-child_th:last-child]:rounded-tr-lg [&_tr:first-child_th:last-child]:border-r-0 [&_tr:only-child_th:first-child]:rounded-bl-lg [&_tr:only-child_th:last-child]:rounded-br-lg [&_tr:first-child_th:first-child[rowspan]]:rounded-bl-lg [&_tr:first-child_th:last-child[rowspan]]:rounded-br-lg',
        props.class,
      )
    "
  >
    <slot />
  </thead>
</template>
