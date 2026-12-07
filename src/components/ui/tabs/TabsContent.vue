<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { TabsContent, type TabsContentProps, useForwardProps } from 'reka-ui';
const props = defineProps<TabsContentProps & { class?: HTMLAttributes['class'] }>();
const forwarded = useForwardProps(reactiveOmit(props, 'class'));
</script>
<template>
  <TabsContent
    data-slot="tabs-content"
    v-bind="forwarded"
    :class="cn('focus-visible:outline-ring', props.class)"
    ><slot
  /></TabsContent>
</template>
