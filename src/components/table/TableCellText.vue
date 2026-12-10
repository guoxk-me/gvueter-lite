<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { nextTick, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

import { useResizeObserver } from '@vueuse/core';
import { useAppI18n } from '@/locales';
const { t } = useAppI18n();
const props = defineProps<{
  text: string;
  wrap?: boolean;
  title: string;
  hasExplicitWidth?: boolean;
  maxWidth?: number;
}>();
const container = useTemplateRef<HTMLElement>('container');
const label = useTemplateRef<HTMLElement>('label');
const isTruncated = shallowRef(false);
const isExpanded = shallowRef(false);
const tooltipOpen = shallowRef(false);
// AI modified: only clipped text enters the tab order; shared buttons also expose full text via tooltip and click-to-expand.
function checkOverflow() {
  if (!isExpanded.value) {
    isTruncated.value =
      !props.wrap && Boolean(label.value && label.value.scrollWidth > label.value.clientWidth + 1);
    if (!isTruncated.value) tooltipOpen.value = false;
  }
}
useResizeObserver(container, checkOverflow);
watch(
  () => [props.text, props.wrap, props.hasExplicitWidth, props.maxWidth],
  async () => {
    isExpanded.value = false;
    tooltipOpen.value = false;
    await nextTick();
    checkOverflow();
  },
  { immediate: true },
);
watch(isExpanded, async (expanded) => {
  if (expanded) {
    tooltipOpen.value = false;
    return;
  }
  await nextTick();
  checkOverflow();
});
let focusFrame: number | undefined;
onBeforeUnmount(() => {
  if (focusFrame !== undefined) cancelAnimationFrame(focusFrame);
});
function handleTooltipOpenChange(open: boolean) {
  if (focusFrame !== undefined) cancelAnimationFrame(focusFrame);
  const trigger = label.value?.closest('button');
  // AI modified: keyboard focus scrolls the cell into view before its tooltip can stay open.
  if (open && !tooltipOpen.value && trigger?.matches(':focus-visible')) {
    focusFrame = requestAnimationFrame(() => {
      focusFrame = undefined;
      tooltipOpen.value =
        document.activeElement === trigger && !isExpanded.value && isTruncated.value;
    });
    return;
  }
  tooltipOpen.value = open && !isExpanded.value && isTruncated.value;
}
</script>
<template>
  <span
    ref="container"
    class="block min-w-0"
    :class="maxWidth ? undefined : hasExplicitWidth ? 'w-full' : 'max-w-64'"
    :style="maxWidth ? { maxWidth: `${maxWidth}px` } : undefined"
  >
    <Tooltip
      v-if="isTruncated || isExpanded"
      :open="isExpanded ? false : tooltipOpen"
      :disabled="isExpanded"
      @update:open="handleTooltipOpenChange"
    >
      <TooltipTrigger as-child>
        <Button
          variant="link"
          type="button"
          data-slot="table-text-toggle"
          class="block h-auto px-0 py-0 w-full rounded-sm text-inherit underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
          style="text-align: inherit"
          :aria-label="
            isExpanded
              ? t('table.content.cellTextCollapse', { title, text })
              : t('table.content.cellTextExpand', { title, text })
          "
          :aria-expanded="isExpanded"
          @click="isExpanded = !isExpanded"
          @keydown.esc="
            (event: KeyboardEvent) => {
              if (!isExpanded) return;
              event.preventDefault();
              isExpanded = false;
            }
          "
        >
          <span
            ref="label"
            class="block"
            :class="isExpanded ? 'whitespace-normal break-words' : 'truncate'"
            >{{ text }}</span
          >
        </Button>
      </TooltipTrigger>
      <TooltipContent
        data-table-cell-tooltip
        :side-offset="6"
        class="max-w-sm break-words whitespace-pre-wrap text-xs leading-relaxed select-text"
      >
        {{ text }}
      </TooltipContent>
    </Tooltip>
    <span
      v-else
      ref="label"
      class="block"
      :class="wrap ? 'whitespace-normal break-words' : 'truncate'"
      >{{ text }}</span
    >
  </span>
</template>
