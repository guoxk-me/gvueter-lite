<script setup lang="ts" generic="T extends string | number = string | number">
import type { HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { TabsRoot, type TabsRootProps, type TabsRootEmits, useForwardPropsEmits } from 'reka-ui';
const props = withDefaults(defineProps<TabsRootProps<T> & { class?: HTMLAttributes['class'] }>(), {
  unmountOnHide: true,
});
const emit = defineEmits<TabsRootEmits<T>>();
const forwarded = useForwardPropsEmits(reactiveOmit(props, 'class'), emit);
</script>
<template>
  <TabsRoot data-slot="tabs" v-slot="slotProps" v-bind="forwarded" :class="props.class"
    ><slot v-bind="slotProps"
  /></TabsRoot>
</template>
