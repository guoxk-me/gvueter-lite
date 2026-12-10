<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { cn } from 'cn';
const props = withDefaults(
  defineProps<{
    layout?: 'table' | 'content' | 'split';
    as?: 'section' | 'div' | 'article';
    class?: HTMLAttributes['class'];
  }>(),
  { layout: 'table', as: 'section' },
);
// AI modified: pages can retain their grid, card and print styling on the same root element.
const layouts = {
  table: 'mx-auto flex w-full min-h-0 min-w-0 max-w-[1440px] flex-1 flex-col gap-4',
  content: 'mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-4',
  split: 'mx-auto flex h-full min-h-0 min-w-0 w-full max-w-[1440px] flex-col gap-4 lg:flex-row',
};
</script>
<template>
  <component :is="as" :class="cn(layouts[layout], props.class)"><slot /></component>
</template>
