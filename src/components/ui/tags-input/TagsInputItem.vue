<script setup lang="ts">
import type { TagsInputItemProps } from 'reka-ui';
import type { HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { TagsInputItem, useForwardProps } from 'reka-ui';

const props = defineProps<TagsInputItemProps & { class?: HTMLAttributes['class'] }>();

const delegatedProps = reactiveOmit(props, 'class');
const forwarded = useForwardProps(delegatedProps);
</script>

<template>
  <TagsInputItem
    data-slot="tags-input-item"
    v-bind="forwarded"
    :class="
      cn(
        'bg-card text-foreground ring-border/70 data-active:ring-ring inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs font-medium ring-1 transition-colors',
        props.class,
      )
    "
  >
    <slot />
  </TagsInputItem>
</template>
