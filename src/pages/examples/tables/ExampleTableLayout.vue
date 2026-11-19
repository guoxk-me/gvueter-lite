<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, shallowRef, useId } from 'vue';

import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectGroup,
  SelectItem,
} from '@/components/ui/select';

import { ChevronRight } from '@lucide/vue';
import type { ListPreview, ListPreviewState } from './structure-query';
defineProps<{ description: string }>();
const state = defineModel<ListPreviewState>({ required: true });
// AI modified: demo runs change only example query context, so replay never disables business caching.
const demoId = useId();
const demoRun = shallowRef(0);
const preview = computed<ListPreview>(() => ({
  state: state.value,
  run: `${demoId}-${demoRun.value}`,
}));
const stateLabels = {
  normal: '正常数据',
  empty: '空数据',
  slow: '慢速加载',
  error: '持续失败',
  retryable: '首次失败，可重试',
};
function selectState(value: unknown) {
  if (
    value === 'normal' ||
    value === 'empty' ||
    value === 'slow' ||
    value === 'error' ||
    value === 'retryable'
  ) {
    state.value = value;
    demoRun.value++;
  }
}
</script>
<template>
  <!-- AI modified: scene pages share spacing and state controls, while keeping separate routes and menus. -->
  <div class="structure-example mx-auto flex w-full min-w-0 max-w-[1440px] flex-col gap-3">
    <!-- AI modified: secondary explanations and all demo controls share one disclosure to leave the first screen for rows. -->
    <!-- AI modified: shared disclosure provides consistent keyboard and expanded-state behavior. -->
    <Collapsible class="text-xs text-muted-foreground">
      <CollapsibleTrigger as-child
        ><Button
          variant="ghost"
          type="button"
          data-slot="example-preview-trigger"
          class="group min-h-11 h-auto justify-start px-0 py-2 whitespace-normal text-left md:min-h-8"
          ><ChevronRight
            data-icon="inline-start"
            class="shrink-0 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
            aria-hidden="true"
          />
          <span>查看状态示例</span><span class="ml-3">本地示例数据</span>
          <span v-if="state !== 'normal'" class="ml-3 text-foreground"
            >列表：{{ stateLabels[state] }}</span
          >
          <slot name="state-summary" /> </Button></CollapsibleTrigger
      ><CollapsibleContent>
        <p class="my-2 text-[13px] leading-6">{{ description }}</p>
        <slot name="instructions" />
        <!-- AI modified: explicit labels keep select names independent from option text. -->
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <Label for="structure-preview-state">展示状态</Label
          ><!-- AI modified: use the same styled popup for filters, demo states and pagination. -->
          <Select :model-value="state" @update:model-value="selectState"
            ><SelectTrigger id="structure-preview-state" class="min-h-11 md:min-h-8"
              ><SelectValue /></SelectTrigger
            ><SelectContent position="popper" :collision-padding="8"
              ><SelectGroup
                ><SelectItem value="normal">正常数据</SelectItem
                ><SelectItem value="empty">空数据</SelectItem
                ><SelectItem value="slow">慢速加载</SelectItem
                ><SelectItem value="retryable">首次失败，可重试</SelectItem
                ><SelectItem value="error">持续失败</SelectItem></SelectGroup
              ></SelectContent
            ></Select
          >
          <Button variant="outline" @click="demoRun++">重新演示列表</Button>
          <Button variant="ghost" :disabled="state === 'normal'" @click="selectState('normal')"
            >恢复正常列表</Button
          >
        </div>
        <slot name="states" /> </CollapsibleContent
    ></Collapsible>
    <slot :preview="preview" :restore-normal="() => selectState('normal')" />
  </div>
</template>
<style scoped>
.structure-example :deep(section) {
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card);
  padding: 16px;
  font-size: 13px;
  gap: 12px;
}
.structure-example :deep(form) {
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border);
}
.structure-example :deep([data-slot='table-viewport']) {
  border: 1px solid var(--border);
  border-radius: 8px;
}
.structure-example :deep(thead) {
  background: var(--muted);
}
.structure-example :deep(th),
.structure-example :deep(td) {
  padding: 8px 12px;
}
.structure-example :deep(button),
.structure-example :deep(select),
.structure-example :deep(input) {
  min-height: 44px;
}
.structure-example :deep(button[role='checkbox']) {
  min-height: 16px;
}
.structure-example :deep([data-slot='table-pagination']) {
  bottom: calc(-1 * var(--shell-content-gutter, 0px));
}
@media (max-width: 767px) {
  .structure-example :deep(form) {
    padding-bottom: 12px;
  }
  .structure-example :deep([data-slot='table-pagination']) {
    padding-block: 8px;
  }
  .structure-example :deep(.example-tree-actions) {
    order: 1;
    flex-basis: 100%;
  }
  .structure-example :deep(button[role='checkbox']::after) {
    top: calc(50% - 22px);
    bottom: calc(50% - 22px);
  }
}
@media (min-width: 768px) {
  .structure-example :deep(section) {
    padding: 20px;
  }
  .structure-example :deep(button),
  .structure-example :deep(select),
  .structure-example :deep(input) {
    min-height: 32px;
  }
  .structure-example :deep(button[role='checkbox']) {
    min-height: 16px;
  }
}
</style>
