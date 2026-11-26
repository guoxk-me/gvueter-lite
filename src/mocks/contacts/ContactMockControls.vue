<script setup lang="ts">
// AI modified: explicit imports expose dependencies to type and boundary checks.
import { computed, onMounted, shallowRef } from 'vue';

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
import { useAppI18n } from '@/locales';
import { pickMockCopy } from '../locale';
import { scenarioSchema } from './contracts';
import { readScenario, setScenario, resetContacts } from './controls';

// AI modified: development fault controls are separated from the production contact page.
const props = defineProps<{ isLocked: boolean }>();
const { locale } = useAppI18n();
const copy = computed(() => {
  const lang = locale.value;
  return {
    region: pickMockCopy(lang, '开发 Mock 控制', 'Dev Mock Controls'),
    resetButton: pickMockCopy(lang, '重置模拟数据', 'Reset mock data'),
    scenarioButton: pickMockCopy(lang, '模拟场景', 'Mock scenarios'),
    behaviorLabel: pickMockCopy(lang, '响应行为', 'Response behavior'),
    switchFailed: pickMockCopy(lang, '场景切换失败', 'Failed to switch scenario'),
    resetFailed: pickMockCopy(lang, '重置失败', 'Reset failed'),
    readFailed: pickMockCopy(
      lang,
      '无法读取模拟场景，请重试刷新。',
      'Unable to load mock scenario. Refresh to retry.',
    ),
    options: {
      normal: pickMockCopy(lang, '正常', 'Normal'),
      readFailure: pickMockCopy(lang, '列表读取失败', 'List load failure'),
      saveRejected: pickMockCopy(lang, '保存明确失败', 'Save rejected'),
      refreshFailure: pickMockCopy(lang, '保存成功，刷新失败', 'Saved, refresh failed'),
      unknown: pickMockCopy(lang, '写入成功，响应丢失', 'Written, response lost'),
      unknownPending: pickMockCopy(
        lang,
        '响应丢失，暂不能核实',
        'Response lost, verification pending',
      ),
      slowSave: pickMockCopy(lang, '写入成功，延迟响应', 'Written, delayed response'),
    },
  };
});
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
    toast.error(error instanceof Error ? error.message : copy.value.switchFailed);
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
    toast.error(copy.value.resetFailed);
  } finally {
    isResetting.value = false;
  }
}
onMounted(async () => {
  try {
    scenario.value = await readScenario();
  } catch {
    toast.error(copy.value.readFailed);
  }
});
</script>
<template>
  <section :aria-label="copy.region" class="flex flex-col gap-3">
    <Button
      class="self-start"
      variant="outline"
      :disabled="isLocked || isResetting"
      @click="reset"
      >{{ copy.resetButton }}</Button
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
          />{{ copy.scenarioButton }}</Button
        ></CollapsibleTrigger
      ><CollapsibleContent>
        <div class="mt-3 flex items-center gap-3">
          <Label for="scenario">{{ copy.behaviorLabel }}</Label
          ><!-- AI modified: use the same styled popup for filters, demo states and pagination. -->
          <Select :model-value="scenario" @update:model-value="changeScenario"
            ><SelectTrigger id="scenario" class="min-h-11 md:min-h-8"><SelectValue /></SelectTrigger
            ><SelectContent position="popper" :collision-padding="8"
              ><SelectGroup
                ><SelectItem value="normal">{{ copy.options.normal }}</SelectItem
                ><SelectItem value="read-failure">{{ copy.options.readFailure }}</SelectItem
                ><SelectItem value="save-rejected">{{ copy.options.saveRejected }}</SelectItem
                ><SelectItem value="refresh-failure">{{ copy.options.refreshFailure }}</SelectItem
                ><SelectItem value="unknown">{{ copy.options.unknown }}</SelectItem
                ><SelectItem value="unknown-pending">{{ copy.options.unknownPending }}</SelectItem
                ><SelectItem value="slow-save">{{ copy.options.slowSave }}</SelectItem></SelectGroup
              ></SelectContent
            ></Select
          >
        </div>
      </CollapsibleContent></Collapsible
    >
  </section>
</template>
