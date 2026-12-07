<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { TabsTrigger, type TabsTriggerProps, useForwardProps } from 'reka-ui';
const props = defineProps<TabsTriggerProps & { class?: HTMLAttributes['class'] }>();
const forwarded = useForwardProps(reactiveOmit(props, 'class'));
</script>
<template>
  <TabsTrigger
    data-slot="tabs-trigger"
    v-bind="forwarded"
    :class="
      cn(
        'inline-flex items-center rounded-md px-3 text-sm focus-visible:ring-2 data-[state=active]:bg-secondary disabled:opacity-50',
        props.class,
      )
    "
    ><slot
  /></TabsTrigger>
</template>
