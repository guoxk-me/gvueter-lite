<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { TabsList, type TabsListProps, useForwardProps } from 'reka-ui';
const props = defineProps<TabsListProps & { class?: HTMLAttributes['class'] }>();
const forwarded = useForwardProps(reactiveOmit(props, 'class'));
</script>
<template>
  <TabsList
    data-slot="tabs-list"
    v-bind="forwarded"
    :class="cn('flex flex-wrap items-center border-b', props.class)"
    ><slot
  /></TabsList>
</template>
