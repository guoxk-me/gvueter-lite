<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from 'cn';
// AI modified: advanced tables own their scroll region; avoid nesting scroll containers that break sticky cells.
defineOptions({ inheritAttrs: false });
const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes['class'];
    scrollable?: boolean;
  }>(),
  { scrollable: true },
);
</script>
<template>
  <div
    :data-slot="scrollable ? 'table-container' : undefined"
    :class="scrollable ? 'relative w-full overflow-x-auto' : 'contents'"
  >
    <table
      v-bind="$attrs"
      data-slot="table"
      :class="cn('w-full caption-bottom text-sm', props.class)"
    >
      <slot />
    </table>
  </div>
</template>
