<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { onMounted, shallowRef } from 'vue';

import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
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
import { toast } from 'vue-sonner';
import { useQueryRuntime } from '@/query/runtime';
import { scenarioSchema } from './contracts';
import { readScenario, setScenario, resetContacts } from './controls';

// AI modified: development fault controls are separated from the production contact page.
const props = defineProps<{ isLocked: boolean }>();
const runtime = useQueryRuntime();
const scenario = shallowRef('normal');
const isResetting = shallowRef(false);
async function changeScenario(next: unknown) {
  const chosen = scenarioSchema.safeParse(next);
  if (!chosen.success) return;
  try {
    await setScenario(chosen.data);
    scenario.value = chosen.data;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '场景切换失败');
  }
}
async function reset() {
  if (props.isLocked || isResetting.value) return;
  isResetting.value = true;
  try {
    await resetContacts();
    runtime.operations.clear();
    runtime.client.clear();
    location.reload();
  } catch {
    toast.error('重置失败');
  } finally {
    isResetting.value = false;
  }
}
onMounted(async () => {
  try {
    scenario.value = await readScenario();
  } catch {
    toast.error('无法读取模拟场景，请重试刷新。');
  }
});
</script>
<template>
  <section aria-label="开发 Mock 控制" class="flex flex-col gap-3">
    <Button class="self-start" variant="outline" :disabled="isLocked || isResetting" @click="reset"
      >重置模拟数据</Button
    >
    <!-- AI modified: shared disclosure provides consistent keyboard and expanded-state behavior. -->
    <Collapsible class="rounded-lg border p-4">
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
          />模拟场景</Button
        ></CollapsibleTrigger
      ><CollapsibleContent>
        <div class="mt-3 flex items-center gap-3">
          <Label for="scenario">响应行为</Label
          ><!-- AI modified: use the same styled popup for filters, demo states and pagination. -->
          <Select :model-value="scenario" @update:model-value="changeScenario"
            ><SelectTrigger id="scenario" class="min-h-11 md:min-h-8"><SelectValue /></SelectTrigger
            ><SelectContent position="popper" :collision-padding="8"
              ><SelectGroup
                ><SelectItem value="normal">正常</SelectItem
                ><SelectItem value="read-failure">列表读取失败</SelectItem
                ><SelectItem value="save-rejected">保存明确失败</SelectItem
                ><SelectItem value="refresh-failure">保存成功，刷新失败</SelectItem
                ><SelectItem value="unknown">写入成功，响应丢失</SelectItem
                ><SelectItem value="unknown-pending">响应丢失，暂不能核实</SelectItem
                ><SelectItem value="slow-save">写入成功，延迟响应</SelectItem></SelectGroup
              ></SelectContent
            ></Select
          >
        </div>
      </CollapsibleContent></Collapsible
    >
  </section>
</template>
