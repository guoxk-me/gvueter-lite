<script setup lang="ts">
import { useTabActive } from '@/composables/use-tab-lifecycle';
import type { ComboboxContentEmits, ComboboxContentProps } from 'reka-ui';
import type { HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { ComboboxContent, ComboboxPortal, useForwardPropsEmits } from 'reka-ui';

defineOptions({
  inheritAttrs: false,
});

// AI modified: hidden cached pages must release portaled content and its focus trap.
const isTabActive = useTabActive();
const props = withDefaults(
  defineProps<ComboboxContentProps & { class?: HTMLAttributes['class'] }>(),
  {
    position: 'popper',
    align: 'start',
    sideOffset: 4,
    collisionPadding: 8,
  },
);
const emits = defineEmits<ComboboxContentEmits>();

const delegatedProps = reactiveOmit(props, 'class');
const forwarded = useForwardPropsEmits(delegatedProps, emits);
</script>

<template>
  <ComboboxContent
    v-if="position === 'inline'"
    data-slot="combobox-list"
    v-bind="{ ...$attrs, ...forwarded }"
    :class="cn('w-full outline-hidden', props.class)"
  >
    <slot />
  </ComboboxContent>
  <ComboboxPortal v-else-if="isTabActive">
    <ComboboxContent
      data-slot="combobox-list"
      v-bind="{ ...$attrs, ...forwarded }"
      :class="
        cn(
          'shell-theme shell-popover bg-popover text-popover-foreground data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 ring-foreground/10 z-50 w-[max(var(--reka-combobox-trigger-width),12rem)] max-w-[calc(100vw-16px)] origin-(--reka-combobox-content-transform-origin) overflow-hidden rounded-lg shadow-md ring-1 duration-100 motion-reduce:animate-none outline-hidden',
          props.class,
        )
      "
    >
      <slot />
    </ComboboxContent>
  </ComboboxPortal>
</template>
