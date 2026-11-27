<script setup lang="ts">
import type { PinInputRootEmits, PinInputRootProps } from 'reka-ui';
import type { HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { PinInputRoot, useForwardPropsEmits } from 'reka-ui';

const props = withDefaults(
  defineProps<PinInputRootProps<'text' | 'number'> & { class?: HTMLAttributes['class'] }>(),
  {
    type: 'text',
  },
);
const emits = defineEmits<PinInputRootEmits<'text' | 'number'>>();

const delegatedProps = reactiveOmit(props, 'class');
const forwarded = useForwardPropsEmits(delegatedProps, emits);
</script>

<template>
  <PinInputRoot
    v-slot="slotProps"
    data-slot="pin-input"
    v-bind="forwarded"
    :class="cn('flex items-center gap-2', props.class)"
  >
    <slot v-bind="slotProps" />
  </PinInputRoot>
</template>
