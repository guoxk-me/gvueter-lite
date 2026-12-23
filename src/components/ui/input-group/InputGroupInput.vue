<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from 'cn';
import { Input } from '@/components/ui/input';

const props = defineProps<{
  class?: HTMLAttributes['class'];
}>();
</script>

<template>
  <!-- AI modified: let the rounded group paint the background during hover and focus. -->
  <Input
    data-slot="input-group-control"
    :class="
      cn(
        'rounded-none border-0 bg-transparent shadow-none ring-0 hover:bg-transparent focus-visible:bg-transparent focus-visible:ring-0 disabled:bg-transparent aria-invalid:ring-0 dark:bg-transparent dark:disabled:bg-transparent flex-1',
        props.class,
      )
    "
  />
</template>
