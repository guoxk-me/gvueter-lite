<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { nextTick, shallowRef, useTemplateRef, watch } from 'vue';

import { Button } from '@/components/ui/button';

import { useResizeObserver } from '@vueuse/core';
const props = defineProps<{ text: string; wrap?: boolean; title: string }>();
const container = useTemplateRef<HTMLElement>('container');
const label = useTemplateRef<HTMLElement>('label');
const isTruncated = shallowRef(false);
const isExpanded = shallowRef(false);
// AI modified: only clipped text enters the tab order; shared buttons also expose full text to touch users.
function checkOverflow() {
  if (!isExpanded.value)
    isTruncated.value =
      !props.wrap && Boolean(label.value && label.value.scrollWidth > label.value.clientWidth + 1);
}
useResizeObserver(container, checkOverflow);
watch(
  () => [props.text, props.wrap],
  async () => {
    isExpanded.value = false;
    await nextTick();
    checkOverflow();
  },
  { immediate: true },
);
</script>
<template>
  <span ref="container" class="block min-w-0 max-w-64">
    <Button
      variant="link"
      v-if="isTruncated || isExpanded"
      type="button"
      data-slot="table-text-toggle"
      class="block h-auto px-0 py-0 w-full rounded-sm text-inherit underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
      style="text-align: inherit"
      :aria-label="`${title}：${text}，${isExpanded ? '收起' : '查看完整内容'}`"
      :aria-expanded="isExpanded"
      :title="text"
      @click="isExpanded = !isExpanded"
      @keydown.esc.prevent="isExpanded = false"
    >
      <span
        ref="label"
        class="block"
        :class="isExpanded ? 'whitespace-normal break-words' : 'truncate'"
        >{{ text }}</span
      >
    </Button>
    <span
      v-else
      ref="label"
      class="block"
      :class="wrap ? 'whitespace-normal break-words' : 'truncate'"
      >{{ text }}</span
    >
  </span>
</template>
